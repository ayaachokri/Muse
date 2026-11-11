# MUSE — Data Model

> Status: **Phase 0 draft — awaiting approval**
> Conventions: timestamps are **INTEGER epoch milliseconds (UTC)**; IDs are UUIDv4 `TEXT`; booleans are `INTEGER 0/1`; JSON columns are `TEXT` validated by Zod on write.

---

## 1. Overview

```
collections ─┬─< notes >──< note_tags >── tags
 (tree)      │     │
             │     ├──< note_revisions
             │     ├──< asset_refs >── assets
             │     └── (themeId → themes | built-in preset)
themes (user presets) ──< theme_favorites
settings (key/value)
notes_fts (search index, maintained in the same transaction as notes)
```

A **note** has four independent payloads, saved separately so that small edits stay cheap:

| Column         | Holds                                           | Changes when…         |
| -------------- | ----------------------------------------------- | --------------------- |
| `content_json` | ProseMirror/TipTap document (flowing text)      | typing                |
| `objects_json` | array of free-positioned objects                | moving/adding objects |
| `style_json`   | preset reference + sparse token overrides       | restyling             |
| `layout_json`  | page geometry (width, min-height, grid options) | page setup            |

## 2. SQLite schema (migration `001_init.sql`)

```sql
PRAGMA foreign_keys = ON;

-- Collections: notebooks (top level) and folders (nested, max depth 3 enforced in app code)
CREATE TABLE collections (
  id          TEXT PRIMARY KEY,
  parent_id   TEXT REFERENCES collections(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  icon        TEXT,                       -- icon key, e.g. 'book', 'sparkles'
  color       TEXT,                       -- token ref or hex
  cover_json  TEXT,                       -- optional notebook cover style
  sort_order  REAL NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX idx_collections_parent ON collections(parent_id, sort_order);

-- Notes. `seq` is a stable integer key; `id` is the public identifier.
CREATE TABLE notes (
  seq               INTEGER PRIMARY KEY AUTOINCREMENT,
  id                TEXT NOT NULL UNIQUE,
  collection_id     TEXT REFERENCES collections(id) ON DELETE SET NULL,
  title             TEXT NOT NULL DEFAULT '',
  content_json      TEXT NOT NULL,                  -- TipTap JSON
  objects_json      TEXT NOT NULL DEFAULT '[]',     -- SceneObject[]
  style_json        TEXT NOT NULL,                  -- NoteStyle
  layout_json       TEXT NOT NULL,                  -- PageLayout
  plain_text        TEXT NOT NULL DEFAULT '',       -- extracted for search & previews
  excerpt           TEXT NOT NULL DEFAULT '',       -- first ~160 chars for cards
  word_count        INTEGER NOT NULL DEFAULT 0,
  doc_schema_version INTEGER NOT NULL DEFAULT 1,    -- content/objects format version
  revision          INTEGER NOT NULL DEFAULT 1,     -- optimistic concurrency
  is_pinned         INTEGER NOT NULL DEFAULT 0,
  is_favorite       INTEGER NOT NULL DEFAULT 0,
  sort_order        REAL NOT NULL DEFAULT 0,
  created_at        INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL,
  last_opened_at    INTEGER,
  deleted_at        INTEGER                         -- NULL = alive, else in Trash
);
CREATE INDEX idx_notes_collection ON notes(collection_id, deleted_at, sort_order);
CREATE INDEX idx_notes_updated    ON notes(deleted_at, updated_at DESC);
CREATE INDEX idx_notes_pinned     ON notes(is_pinned, deleted_at);

-- Tags
CREATE TABLE tags (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL COLLATE NOCASE UNIQUE,
  color TEXT
);
CREATE TABLE note_tags (
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  tag_id  TEXT NOT NULL REFERENCES tags(id)  ON DELETE CASCADE,
  PRIMARY KEY (note_id, tag_id)
);
CREATE INDEX idx_note_tags_tag ON note_tags(tag_id);

-- User-created presets (built-ins live in code). A user preset is a SELF-CONTAINED
-- snapshot of tokens; `based_on` is provenance only.
CREATE TABLE themes (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  based_on    TEXT,                     -- e.g. 'muse.dark-academia@1'
  tokens_json TEXT NOT NULL,            -- Record<TokenPath, string>
  schema_ver  INTEGER NOT NULL DEFAULT 1,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE TABLE theme_favorites (          -- works for built-in AND user presets
  theme_id   TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);

-- Assets: content-addressed files in userData/assets
CREATE TABLE assets (
  id            TEXT PRIMARY KEY,       -- sha256 hex of file bytes
  kind          TEXT NOT NULL CHECK (kind IN ('image','font')),
  mime          TEXT NOT NULL,
  ext           TEXT NOT NULL,
  byte_size     INTEGER NOT NULL,
  width         INTEGER,
  height        INTEGER,
  original_name TEXT,
  created_at    INTEGER NOT NULL
);
-- Derived on every note save; used for orphan garbage-collection
CREATE TABLE asset_refs (
  note_id  TEXT NOT NULL REFERENCES notes(id)  ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  PRIMARY KEY (note_id, asset_id)
);
CREATE INDEX idx_asset_refs_asset ON asset_refs(asset_id);

-- Snapshots for recovery ("restore previous version")
CREATE TABLE note_revisions (
  id           TEXT PRIMARY KEY,
  note_id      TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  created_at   INTEGER NOT NULL,
  reason       TEXT NOT NULL CHECK (reason IN ('interval','theme-apply','pre-delete','manual','pre-restore')),
  title        TEXT NOT NULL,
  content_json TEXT NOT NULL,
  objects_json TEXT NOT NULL,
  style_json   TEXT NOT NULL,
  layout_json  TEXT NOT NULL
);
CREATE INDEX idx_revisions_note ON note_revisions(note_id, created_at DESC);
-- Retention (app code): keep newest 30 per note; thin older ones.

-- App settings
CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Full-text search. Standalone (not external-content) so VACUUM can never desync rowids.
-- Maintained inside the same transaction as note writes. Trigram = substring search incl. CJK.
CREATE VIRTUAL TABLE notes_fts USING fts5(
  note_id UNINDEXED,
  title,
  body,
  tokenize = 'trigram'
);
```

**Search note:** trigram needs ≥ 3 characters. For 1–2 character queries (common in Chinese/Japanese), the search service falls back to `LIKE '%q%'` over `title` and `plain_text`. Deleted notes are excluded by joining `notes.deleted_at IS NULL`.

**Settings keys (initial):** `app.theme`, `app.accent`, `ui.sidebar.width`, `ui.sidebar.density`, `ui.inspector.open`, `editor.defaultPresetId`, `editor.autosaveDelayMs`, `data.trashRetentionDays`, `data.autoBackup`, `ui.reducedMotion`.

## 3. TypeScript model (`src/shared/model/`)

```ts
// ───────── Identity & basics ─────────
export type ID = string // UUIDv4
export type Millis = number // epoch ms UTC
export type TokenPath = string // e.g. 'color.text', 'font.h1.family' (see §5)
export type TokenValue = string // CSS-ready value, or token ref '{color.accent}', or 'asset:<sha256>'
export type TokenMap = Partial<Record<TokenPath, TokenValue>>

// ───────── Collections ─────────
export interface Collection {
  id: ID
  parentId: ID | null
  name: string
  icon?: string
  color?: TokenValue
  cover?: unknown
  sortOrder: number
  createdAt: Millis
  updatedAt: Millis
}

// ───────── Notes ─────────
export interface NoteMeta {
  // lightweight, for lists & cards
  id: ID
  collectionId: ID | null
  title: string
  excerpt: string
  wordCount: number
  tagIds: ID[]
  isPinned: boolean
  isFavorite: boolean
  themeId: ThemeId
  hasOverrides: boolean // card preview needs these
  createdAt: Millis
  updatedAt: Millis
  deletedAt: Millis | null
}

export interface Note extends NoteMeta {
  content: TipTapDoc // content_json
  objects: SceneObject[] // objects_json
  style: NoteStyle // style_json
  layout: PageLayout // layout_json
  docSchemaVersion: number
  revision: number
}

export type TipTapDoc = { type: 'doc'; content?: unknown[] } // validated by schema, not by Zod internals

export type ThemeId = string // built-in: 'muse.<slug>@<version>' e.g. 'muse.pixel-arcade@1'; user: UUID

export interface NoteStyle {
  themeId: ThemeId
  overrides: TokenMap // sparse; keys present ⇒ "customized"
}

export interface PageLayout {
  width: number // logical px at 100% zoom; default 820
  minHeight: number // default 1100
  showGrid: boolean // alignment grid overlay (UI aid; not saved in export)
}

// ───────── Positioned objects ─────────
export type ObjectKind = 'sticky' | 'sticker' | 'image' | 'textbox' | 'shape'
export type ObjectLayerName = 'below' | 'above'

export interface ObjectBase {
  id: ID
  kind: ObjectKind
  layer: ObjectLayerName // z-order = array index within layer
  x: number
  y: number // top-left, logical px, page space
  w: number
  h: number
  rotation: number // degrees, 0–360
  locked: boolean
  opacity: number // 0–1
  name?: string // shown in the layers panel
  style?: TokenMap // per-object token overrides (fill, border, shadow, font…)
}

export interface StickyObject extends ObjectBase {
  kind: 'sticky'
  text: TipTapDoc
  color: TokenValue
}
export interface TextBoxObject extends ObjectBase {
  kind: 'textbox'
  text: TipTapDoc
}
export interface StickerObject extends ObjectBase {
  kind: 'sticker'
  source: AssetSource
  flipX?: boolean
}
export interface ImageObject extends ObjectBase {
  kind: 'image'
  source: AssetSource
  fit: 'cover' | 'contain' | 'fill'
  crop?: { x: number; y: number; w: number; h: number }
  frame?: 'none' | 'polaroid' | 'tape' | 'rounded'
}
export interface ShapeObject extends ObjectBase {
  kind: 'shape'
  shape: 'rect' | 'ellipse' | 'star' | 'heart' | 'arrow' | 'blob' | 'tape' | 'line'
  fill: TokenValue
  stroke?: TokenValue
  strokeWidth?: number
}

export type SceneObject = StickyObject | TextBoxObject | StickerObject | ImageObject | ShapeObject

// NOTE (Phase 5b): the model as built is in src/shared/model/objects.ts and differs from the
// sketch above: an object's look is a small typed `style` (fill, stroke, shadow name, radius,
// font, ...) instead of a TokenMap, sticky colour is `style.fill` (left out = the aesthetic's
// sticky colour), shapes use `style` too, and `crop` is not implemented yet.

/** Where pixels come from. Bundled stickers vs imported user assets. */
export type AssetSource =
  | { type: 'builtin'; id: string } // resources/stickers/registry.json
  | { type: 'asset'; id: string } // sha256 → muse-asset://<id>

// ───────── Themes / presets ─────────
export interface Theme {
  id: ThemeId
  name: string
  kind: 'builtin' | 'user'
  version: number
  category?: PresetCategory
  basedOn?: ThemeId
  tokens: TokenMap // sparse over APP_DEFAULTS; user presets store the FULL resolved set
  objectDefaults?: Partial<Record<ObjectKind, TokenMap>> // defaults when inserting an object under this theme
  previewSample?: 'standard' | 'code' | 'scrapbook' // which sample page the gallery renders
}
export type PresetCategory =
  | 'retro'
  | 'fan'
  | 'japanese'
  | 'chinese'
  | 'cute'
  | 'minimal'
  | 'academia'
  | 'art'
  | 'music'
  | 'tech'
  | 'custom'

// ───────── Assets ─────────
export interface Asset {
  id: string // sha256 hex
  kind: 'image' | 'font'
  mime: string
  ext: string
  byteSize: number
  width?: number
  height?: number
  originalName?: string
  createdAt: Millis
}

// ───────── Settings ─────────
export interface Settings {
  'app.theme': 'paper' | 'ink' | 'contrast'
  'app.accent': string
  'ui.sidebar.width': number
  'ui.sidebar.density': 'comfortable' | 'compact'
  'editor.defaultPresetId': ThemeId
  'editor.autosaveDelayMs': number
  'data.trashRetentionDays': number
  'data.autoBackup': boolean
  // …
}
```

## 4. Rich-text content (TipTap JSON)

**Node types:** `doc`, `paragraph`, `heading{level 1-3}`, `bulletList`, `orderedList`, `listItem`, `taskList`, `taskItem{checked}`, `blockquote`, `codeBlock{language}`, `horizontalRule` (rendered via `decor.divider`), `table`, `tableRow`, `tableHeader`, `tableCell`, `image{assetId, alt, width}`, **`section{tokens}`**, `hardBreak`, `text`.

**Marks:** `bold`, `italic`, `underline`, `strike`, `code`, `link{href}`, `highlight{color}`, `textStyle{fontFamily, fontSize, color}`.

**Block attributes (global):** `align`, `lineHeight`, `spaceAfter`.

**Example**

```json
{
  "type": "doc",
  "content": [
    {
      "type": "heading",
      "attrs": { "level": 1, "align": "center" },
      "content": [{ "type": "text", "text": "Operating Systems — Week 3" }]
    },
    {
      "type": "section",
      "attrs": {
        "tokens": {
          "color.text": "#2b2b2b",
          "color.page-bg": "#fff3b0",
          "font.body.family": "\"Caveat\", cursive"
        }
      },
      "content": [
        {
          "type": "paragraph",
          "content": [
            { "type": "text", "text": "Deadlock needs " },
            {
              "type": "text",
              "text": "four",
              "marks": [
                { "type": "bold" },
                { "type": "textStyle", "attrs": { "color": "{color.accent}" } }
              ]
            },
            { "type": "text", "text": " conditions." }
          ]
        }
      ]
    },
    {
      "type": "codeBlock",
      "attrs": { "language": "c" },
      "content": [{ "type": "text", "text": "pthread_mutex_lock(&m);" }]
    },
    { "type": "image", "attrs": { "assetId": "9f2c…e1", "alt": "Resource graph", "width": 420 } }
  ]
}
```

- `assetId` values are hashes, resolved to `muse-asset://<hash>` at render time; on save, the main process extracts them into `asset_refs`.
- A color string beginning with `{` is a **theme reference**; it renders as `var(--muse-<path>)`. Anything else is a **literal**.

## 5. Token catalog (the contract between presets, inspector, and renderer)

Token path → CSS variable: `color.page-bg` ⇒ `--muse-color-page-bg`. The catalog (`themes/catalog.ts`) records for each token: _type_, _default_, _constraints_, _UI group_, and _control_. The inspector UI is **generated from the catalog**, so adding a token needs no new UI code.

| Group                                                                                                                          | Token paths                                                                                                                                                                                                                                                                                                                                                                                               | Type                                  |
| ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| **Color**                                                                                                                      | `color.page-bg`, `color.desk-bg` (area around the page), `color.text`, `color.text-muted`, `color.heading`, `color.accent`, `color.accent-2`, `color.link`, `color.border`, `color.quote-bar`, `color.code-bg`, `color.code-text`, `color.highlight`, `color.selection`, `color.checkbox`                                                                                                                 | color                                 |
| **Text roles** (for each `body`, `h1`, `h2`, `h3`, `quote`, `code`, `caption`; plus `font.label.family` for small annotations) | `font.<role>.family`, `.size`, `.weight`, `.style` (normal/italic), `.line` (line-height), `.tracking`, `.color`, `.space-after`, `.transform`                                                                                                                                                                                                                                                            | font / length / number / enum / color |
| **Page**                                                                                                                       | `page.margin-x`, `page.margin-y`, `page.padding`, `page.radius`, `page.border-width`, `page.border-style`, `page.border-color`, `page.shadow`                                                                                                                                                                                                                                                             | length / enum / color                 |
| **Background**                                                                                                                 | `page.pattern` (`none`, `lines`, `grid`, `dots`, `graph`, `washi`, `lattice`, `dither`, `paper-noise`, …), `page.pattern-color`, `page.pattern-scale`, `page.bg-image` (`asset:<id>` or `none`), `page.bg-image-fit`                                                                                                                                                                                      | enum / color / asset                  |
| **Spacing**                                                                                                                    | `space.block-gap`, `space.list-indent`, `space.table-padding`                                                                                                                                                                                                                                                                                                                                             | length                                |
| **Decoration** (select registered implementations)                                                                             | `decor.divider` (`solid`, `dashed`, `stitch`, `pixel`, `brush`, `lattice`, `ornament`), `decor.bullet` (`disc`, `pixel`, `star`, `sakura`, `diamond`, `dash`), `decor.checkbox` (`square`, `rounded`, `pixel`, `heart`), `decor.corner` (`none`, `pixel`, `washi`, `lattice`, `ornate`, `tape`), `decor.frame` (`none`, `double`, `pixel`, `deckle`, `ticket`), `decor.quote` (`bar`, `marks`, `bracket`) | enum                                  |
| **Object defaults**                                                                                                            | `object.sticky.bg`, `object.radius`, `object.shadow`, `object.border`, `object.font`                                                                                                                                                                                                                                                                                                                      | color / length / enum                 |

**Constraints example**

```ts
{ path: 'font.body.size', type: 'length', unit: 'px', min: 8, max: 96, default: '16px', group: 'Typography', label: 'Body size' }
{ path: 'color.text',     type: 'color',  default: '#1f1f1f', group: 'Color', contrastWith: 'color.page-bg', minContrast: 4.5 }
```

## 6. Preset data example (`presets/dark-academia.ts`)

```ts
export const darkAcademia: Theme = {
  id: 'muse.dark-academia@1',
  name: 'Dark Academia',
  kind: 'builtin',
  version: 1,
  category: 'academia',
  previewSample: 'standard',
  tokens: {
    'color.desk-bg': '#1c1510',
    'color.page-bg': '#e9dfc7',
    'color.text': '#2a2118',
    'color.heading': '#5b1f1f',
    'color.accent': '#7a2e2e',
    'color.accent-2': '#b08d57',
    'font.body.family': '"EB Garamond", Georgia, serif',
    'font.body.size': '18px',
    'font.body.line': '1.65',
    'font.h1.family': '"Cormorant Garamond", serif',
    'font.h1.size': '44px',
    'font.h1.weight': '600',
    'page.pattern': 'paper-noise',
    'page.radius': '4px',
    'page.margin-x': '72px',
    'decor.divider': 'ornament',
    'decor.corner': 'ornate',
    'decor.frame': 'deckle',
    'decor.bullet': 'diamond'
  },
  objectDefaults: {
    sticky: {
      'object.sticky.bg': '#d9c79d',
      'object.radius': '2px',
      'object.shadow': '2px 3px 6px rgba(0,0,0,.35)'
    }
  }
}
```

## 7. Resolution algorithm

```ts
function resolveTokens(style: NoteStyle, themes: ThemeLookup): Record<TokenPath, string> {
  const theme = themes.get(style.themeId) ?? themes.get(FALLBACK_THEME_ID) // missing preset → minimal fallback, never a crash
  const flat = { ...APP_DEFAULTS, ...theme.tokens, ...style.overrides }
  // expand references '{color.accent}' (depth ≤ 5, cycle-safe) and 'asset:<id>' → muse-asset://<id>
  return expandRefs(flat)
}
const toCssVars = (m) =>
  Object.fromEntries(Object.entries(m).map(([p, v]) => [`--muse-${p.replace(/\./g, '-')}`, v]))
```

- **Customized?** `path in style.overrides`.
- **Reset token:** `delete overrides[path]`.
- **Apply preset (keep tweaks):** `style.themeId = newId` (overrides untouched).
- **Apply preset (start fresh):** `style = { themeId: newId, overrides: {} }`.
- **Save as preset:** `tokens = resolveTokens(style)`; create user theme; `style = { themeId: newThemeId, overrides: {} }`.
- **Detach on preset delete:** `style = { themeId: FALLBACK, overrides: resolveTokens(old) }`.

## 8. Object defaults on insert

When inserting an object, defaults come from `theme.objectDefaults[kind]` merged over the app defaults and written into the object's own `style` — **a snapshot**. Later preset changes do not restyle existing objects (they are user-placed content), but they _do_ restyle anything referencing theme colors like `{color.accent}`.

## 9. Versioning & migrations

| Layer                | Mechanism                                                                                                                                                  |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SQLite schema        | `PRAGMA user_version`; ordered SQL migrations in a transaction; automatic pre-migration copy.                                                              |
| Note document format | `notes.doc_schema_version`; pure functions `migrateDoc(v → v+1)` applied on read (lazy) and persisted on next save; fixtures for every historical version. |
| Presets              | `id@version`; user presets carry `schema_ver`; catalog tokens never repurposed — only added or deprecated with an alias map.                               |
| Backup archive       | `manifest.json` with `appVersion`, `schemaVersion`; restore refuses archives from newer schemas with a clear message.                                      |

## 10. Asset lifecycle

1. **Import** (drop/paste/dialog) → bytes to main → size/MIME sniff → compute SHA-256 → if exists, reuse; else write `assets/<aa>/<hash>.<ext>` + `assets` row + thumbnail (≤ 512 px) via `nativeImage`.
2. **Reference** from notes via `assetId`; `asset_refs` rebuilt on each save (inside the transaction).
3. **Render** via `muse-asset://<hash>` (and `muse-asset://<hash>?thumb=1` for cards).
4. **Garbage collection** (startup, after trash purge): delete assets with zero refs and older than 7 days (grace period so undo and revisions still work). Revisions also contribute to refs — ref rows are computed from live notes **and** retained revisions.
5. **Backup** includes all referenced assets; restore re-verifies hashes.

## 11. Validation limits (enforced in main)

| Item               | Limit                                                                              |
| ------------------ | ---------------------------------------------------------------------------------- |
| `content_json`     | ≤ 10 MB                                                                            |
| objects per note   | ≤ 2,000; each `w,h` in 8…8000, `x,y` in −2000…20000                                |
| image import       | ≤ 25 MB; png/jpg/webp/gif/svg(≤ 2 MB)                                              |
| title              | ≤ 300 chars                                                                        |
| tags per note      | ≤ 50                                                                               |
| revisions per note | newest 30 kept                                                                     |
| token values       | ≤ 2 KB each; paths must exist in the catalog (unknown paths are dropped on import) |

> **Implemented subset (Phase 2 batch 1):** `themes/catalog.ts` holds the tokens currently in use (24). It is the source of truth; this table describes the full target.
