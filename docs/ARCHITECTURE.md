# MUSE — Technical Architecture

> Status: **Phase 0 draft — awaiting approval**
> Version numbers below are _families_, not pins. Exact versions are verified with `npm view <pkg> version` and pinned in Phase 1.

---

## 1. Architectural overview

```
┌────────────────────────── Electron app ──────────────────────────┐
│                                                                  │
│  MAIN PROCESS (Node.js, trusted)                                 │
│  ├─ Window & lifecycle        ├─ SQLite (better-sqlite3)         │
│  ├─ IPC handlers (validated)  ├─ Asset store (userData/assets)   │
│  ├─ muse-asset:// protocol    ├─ Backup / export / font services │
│  └─ Security policy (CSP, navigation, permissions)               │
│            ▲                                                     │
│            │  typed, allow-listed IPC (invoke/handle only)       │
│            ▼                                                     │
│  PRELOAD (isolated world)  →  window.muse  (contextBridge API)   │
│            ▲                                                     │
│            │                                                     │
│  RENDERER (Chromium, sandboxed, NO Node, NO fs)                  │
│  React + TypeScript + Vite                                       │
│  ├─ App shell & features (library, gallery, settings…)           │
│  ├─ Theme engine  (tokens → CSS variables)                       │
│  ├─ Editor        (TipTap/ProseMirror)                           │
│  ├─ Object layer  (DOM + transform controller)                   │
│  └─ Stores (Zustand) — UI state & the open-note session          │
└──────────────────────────────────────────────────────────────────┘
```

**Core idea:** the renderer is an _untrusted UI_. It can only ask the main process to do specific, validated things. All persistence, filesystem and OS access lives in main.

## 2. Technology decisions

Each row is a decision (D#), the recommendation, and alternatives considered.

| #   | Concern                 | Recommendation                                                                                              | Alternatives & why not                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --- | ----------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Desktop shell           | **Electron** (current stable, pin exact)                                                                    | Tauri: smaller, but needs Rust and a different webview (WebView2) with less predictable rich-text behavior. Your spec mandates Electron.                                                                                                                                                                                                                                                                                                                                                    |
| D2  | Build tooling           | **electron-vite** (Vite for main, preload and renderer in one config)                                       | Plain Vite + `vite-plugin-electron`: more manual wiring. Electron Forge+Vite: still-evolving Vite support.                                                                                                                                                                                                                                                                                                                                                                                  |
| D3  | Packaging               | **electron-builder** → NSIS installer                                                                       | Electron Forge makers: fine, but electron-builder has simpler Windows config and native-module handling.                                                                                                                                                                                                                                                                                                                                                                                    |
| D4  | UI                      | **React 18/19 + TypeScript (strict)**                                                                       | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| D5  | State                   | **Zustand** (small stores, no boilerplate)                                                                  | Redux Toolkit: heavier. Context-only: re-render problems for editor state.                                                                                                                                                                                                                                                                                                                                                                                                                  |
| D6  | Routing                 | **React Router (HashRouter)** — `file://` pages have no real paths                                          | Custom view-state: fine for MVP, but routes give deep-linking + back/forward for free.                                                                                                                                                                                                                                                                                                                                                                                                      |
| D7  | Rich text               | **TipTap** (ProseMirror), current stable major                                                              | Lexical/Slate: less mature table/code ecosystem for this scope.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| D8  | Database                | **better-sqlite3** (synchronous, fast, FTS5 built in)                                                       | `node:sqlite`: still maturing in Electron's Node; `sql.js` (WASM): must hand-persist whole file; `sqlite3`: async API adds complexity with no benefit here. **Verified in Phase 1:** better-sqlite3 v13 ships **N-API prebuilt binaries inside the npm package** (incl. `win32-x64`). N-API is ABI-stable, so the same binary runs in Node (tests) and Electron — no `electron-rebuild`, no Visual Studio Build Tools, no `postinstall` step. Packaging only needs `asarUnpack: **/*.node`. |
| D9  | DB access layer         | **Plain typed SQL in repositories** + SQL-file migrations (`PRAGMA user_version`)                           | Drizzle/Prisma: extra abstraction to learn and bundle; overkill for ~10 tables.                                                                                                                                                                                                                                                                                                                                                                                                             |
| D10 | Validation              | **Zod** schemas shared by main, preload, renderer                                                           | Manual checks: error-prone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| D11 | Free-positioned objects | **DOM layer + `react-moveable`** for drag/resize/rotate/snap, behind a thin `TransformController` interface | Canvas (Konva/Fabric): great for drawing apps, but sticky notes/text boxes need real text editing, accessibility, and CSS theming — DOM wins. Hand-rolled transforms: rotated-resize math is fiddly; a spike in Phase 8 may still choose custom.                                                                                                                                                                                                                                            |
| D12 | Syntax highlight        | **lowlight** (highlight.js grammars) via TipTap `CodeBlockLowlight`                                         | Shiki: heavier, async.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| D13 | Icons                   | **Lucide** (`lucide-react`) + custom SVGs                                                                   | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| D14 | Styling                 | **CSS Modules + CSS custom properties** (design tokens)                                                     | Tailwind: utility classes fight a runtime-token-driven design; CSS-in-JS: runtime cost.                                                                                                                                                                                                                                                                                                                                                                                                     |
| D15 | Testing                 | **Vitest** (unit) · **React Testing Library** (components) · **Playwright (Electron)** (e2e)                | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| D16 | Lint/format             | ESLint (typescript-eslint, react-hooks) + Prettier                                                          | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| D17 | IDs                     | `crypto.randomUUID()` (UUIDv4) as text                                                                      | ULID/UUIDv7 sortable: unnecessary; `created_at` index suffices.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| D18 | Fonts                   | **@fontsource** packages (OFL), self-hosted, + system fonts via `font-list` (main process)                  | Chromium `queryLocalFonts()`: needs permission plumbing; fallback only.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| D19 | Search                  | **SQLite FTS5, `trigram` tokenizer** + `LIKE` fallback for queries < 3 chars                                | `unicode61` tokenizer can't segment CJK.                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| D20 | Image handling          | Electron `nativeImage` (main) for dimensions & thumbnails                                                   | `sharp`: another native module to package.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

## 3. Process responsibilities

### Main process

- Create the window; enforce the security policy (§5).
- Own the database connection. Run migrations at startup, inside a transaction, after taking a pre-migration backup.
- Register IPC handlers; **every handler validates its input with Zod** and checks the sender.
- Manage the asset store, backup/restore, export, system-font listing, trash purge job.
- Handle close: ask renderer to flush pending saves, wait (max 3 s), then quit.

### Preload

- A single file exposing `window.muse` through `contextBridge.exposeInMainWorld`.
- Each method is a thin wrapper over `ipcRenderer.invoke('<channel>', payload)`. **No raw `ipcRenderer`, no Node modules, and no generic `invoke(channel)` is exposed.**

### Renderer

- Pure browser code. Talks to the world only through `window.muse`.
- Holds an in-memory **note session** (working copy), UI state, and theme state.

## 4. IPC contract

Channels use `domain:action`. All use `invoke/handle` (request→response) except two main→renderer events.

| Domain                     | Operations                                                                                                                                                 |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `notes`                    | `list(query)`, `get(id)`, `create(input)`, `save(patch, expectedRevision)`, `rename`, `duplicate`, `moveToTrash`, `restore`, `purge`, `setFlags` (pin/fav) |
| `collections`              | `list`, `create`, `rename`, `move`, `delete`, `reorder`                                                                                                    |
| `tags`                     | `list`, `create`, `assign`, `unassign`, `delete`                                                                                                           |
| `themes`                   | `listUser`, `saveUser`, `deleteUser`, `setFavorite`, `import`, `export`                                                                                    |
| `assets`                   | `importBytes({name, bytes})` (drag/drop & paste), `importFromDialog()` (main opens picker), `getInfo(id)`                                                  |
| `search`                   | `query({text, filters})`                                                                                                                                   |
| `revisions`                | `list(noteId)`, `get(id)`, `restore(id)`                                                                                                                   |
| `settings`                 | `get(key)`, `set(key, value)`, `getAll()`                                                                                                                  |
| `fonts`                    | `listSystem()`                                                                                                                                             |
| `backup`                   | `create()`, `restore()`, `listAuto()`                                                                                                                      |
| `export`                   | `note(id, format)`, `all()`                                                                                                                                |
| `app`                      | `info()`, `openExternal(url)` (http/https/mailto only), `window.*` controls                                                                                |
| **Events (main→renderer)** | `app:beforeClose` (flush request), `backup:progress`                                                                                                       |

**Rules**

1. Types and Zod schemas live in `src/shared/ipc/` and are imported by all three processes — one source of truth.
2. Handlers return a discriminated result `{ ok: true, data } | { ok: false, error: { code, message } }`; the renderer never receives raw stack traces.
3. Renderer sends **bytes**, not file paths, for dropped/pasted files (Electron no longer exposes `File.path`; this also avoids leaking paths).
4. File pickers and save dialogs are opened by _main_; the renderer cannot request arbitrary paths.

## 5. Electron security model

Checklist (each item gets an automated or manual test in Phase 1):

- [ ] `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, `allowRunningInsecureContent: false`, `enableRemoteModule` not used.
- [ ] Strict **Content-Security-Policy** (response header in prod, meta in dev): `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' muse-asset: data: blob:; font-src 'self' muse-asset: data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`. (`'unsafe-inline'` for styles is needed by TipTap/Moveable inline styles; scripts stay locked down.)
- [ ] `webContents.setWindowOpenHandler(() => ({ action: 'deny' }))` and `will-navigate` blocked; links open only via `shell.openExternal` after URL-scheme allow-list.
- [ ] `session.setPermissionRequestHandler` denies everything (camera, mic, notifications, etc.); `setPermissionCheckHandler` likewise.
- [ ] IPC: allow-listed channels only; **validate sender** (`event.senderFrame.url` must be the app's own origin); validate payloads with Zod; size-limit byte payloads.
- [ ] **Custom protocol `muse-asset://<sha256>`** registered as privileged/standard, resolves _only_ by hash to `userData/assets/<aa>/<hash>.<ext>`; no path input, so path traversal is impossible by construction.
- [ ] **SVG** user files are rendered only through `<img>` (scripts never execute) and are never inlined into the DOM; uploaded SVGs are additionally size-limited.
- [ ] Imported image MIME is sniffed from magic bytes in main (not trusted from the extension).
- [ ] **Electron Fuses** (`@electron/fuses`) at package time: disable `RunAsNode`, `NodeOptions` env var, CLI inspect; enable `OnlyLoadAppFromAsar`, `EnableEmbeddedAsarIntegrityValidation`.
- [ ] Single-instance lock (prevents two processes opening the same SQLite DB).
- [ ] Dependency hygiene: `npm audit` in CI, lockfile committed, exact versions for Electron.
- [ ] Rich-text **link sanitization**: only `http`, `https`, `mailto` hrefs allowed in TipTap `Link`; pasted HTML is sanitized by ProseMirror's schema (unknown nodes/marks dropped).
- [ ] No remote content loaded at runtime; no analytics.

## 6. Persistence architecture

### Storage locations (`app.getPath('userData')`, i.e. `%APPDATA%/MUSE`)

```
MUSE/
├─ muse.db            (+ muse.db-wal, muse.db-shm)
├─ assets/ab/ab12…ef.png        content-addressed (sha256), sharded by 2 chars
├─ backups/auto-YYYYMMDD.musebackup
└─ logs/main.log
```

### Database settings

`journal_mode=WAL`, `synchronous=NORMAL`, `foreign_keys=ON`, `busy_timeout=3000`. Schema versioning with `PRAGMA user_version` + ordered `NNN_name.sql` migrations. Before any migration, the DB is copied to `backups/pre-migration-<version>.db`.

### Autosave flow

```
keystroke / object change
   → renderer marks session dirty (status: "Unsaved")
   → debounce 800 ms (max wait 5 s while continuously typing)
   → status "Saving…" → IPC notes:save({ patch, expectedRevision })
   → main: validate → BEGIN
        UPDATE notes … revision = revision + 1 (fails if revision mismatch)
        update FTS row, asset_refs
        maybe create snapshot (≥ 10 min since last, or on theme apply / before delete)
     COMMIT
   → returns { revision, updatedAt } → status "Saved 14:02"
   → on error: status "Error — Retry", changes stay in memory; nothing is discarded
```

- **Optimistic concurrency** via `revision` protects against two windows or a stale session overwriting newer data.
- **Close handshake:** main sends `app:beforeClose`; renderer flushes pending saves and replies; main quits (3 s timeout then shows a "couldn't save" dialog rather than silently quitting).
- **Partial patches:** the renderer sends only changed fields (`content`, `objects`, `style`, `title`) so a style tweak doesn't rewrite a 5 MB document.

### Trash & recovery

Soft delete via `deleted_at`. A startup job purges items older than the retention window and garbage-collects orphan assets (reference counted through `asset_refs`).

### Backup / restore

`.musebackup` = zip containing a consistent DB copy (`better-sqlite3`'s online `backup()` API) + `assets/` + `manifest.json` (app version, schema version, counts, checksums). Restore validates the manifest, writes into a temp dir, then atomically swaps and restarts.

## 7. Editor architecture (TipTap)

- **Document = ProseMirror JSON** stored in `notes.content_json`, plus extracted `plain_text` for search.
- Extensions: `StarterKit` essentials, `Table` (+Row/Header/Cell), `TaskList/TaskItem`, `Link`, `Highlight`, `TextStyle` + `Color` + `FontFamily`, `CodeBlockLowlight`, `Placeholder`, `TextAlign`, `CharacterCount`, `Typography` (smart quotes; optional).
- **Custom extensions (ours):**
  | Extension                   | Purpose                                                                               |
  | --------------------------- | ------------------------------------------------------------------------------------- |
  | `FontSize` (on `TextStyle`) | inline font size                                                                      |
  | `BlockStyle` (global attrs) | `lineHeight`, `spaceAfter`, `align` on paragraphs/headings/lists                      |
  | `Section` (block node)      | container with sparse **token overrides** → local typography/colors/background/border |
  | `MuseImage`                 | inline image node whose `src` is an `asset:` id resolved to `muse-asset://`           |
  | `Divider`                   | styled horizontal rule using `decor.divider` token                                    |
- **Rendering styles come from CSS variables**, not hardcoded values: a heading node renders as `<h1>` and the theme's `--muse-font-h1-*` variables style it. Therefore switching a preset restyles existing content without touching the document.
- **Inline overrides** (a red word, a bigger heading) are marks/attributes in the document — they are explicit user intent and are _never_ altered by preset changes (except theme-reference colors, which follow the preset by design).
- **IME safety:** never re-render the editor DOM during composition; React wraps `EditorContent` with stable props; tests with Japanese IME in the Phase 4 checklist.

## 8. Theme engine & the preset/customization model

### Cascade (lowest → highest priority)

```
1. App defaults           (code constants — guarantees every token has a value)
2. Preset tokens          (built-in or user preset, referenced by id)
3. Note overrides         (sparse map, stored on the note)
4. Section overrides      (sparse map on a Section node → CSS variables scoped to that block)
5. Block attributes       (align, line-height, spacing)
6. Inline marks           (font, size, color, highlight)
```

Levels 2-4 are all _token maps_ resolved into CSS custom properties; levels 5-6 are document data. One mechanism (CSS variable inheritance) serves note, section, and even object styling.

### Resolution

```ts
resolve(note) = { ...APP_DEFAULTS, ...preset(note.themeId).tokens, ...note.overrides }
→ toCssVars(): { '--muse-color-text': '#1f1f1f', '--muse-font-h1-family': '"Playfair Display", serif', … }
→ applied as inline style on the <div class="muse-page"> wrapper only
```

Inheritance carries these variables to the editor, objects, and sections. The app chrome uses a separate `--ui-*` namespace, so a wild page theme can never break the interface.

### Applying a preset — defined behavior

| Action                                 | Effect on **content** | Effect on **overrides**                                                                        | Undo                                  |
| -------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------- |
| **Preview** (hover/click in gallery)   | none                  | none (transient render only, never saved)                                                      | cancel restores                       |
| **Apply — keep my tweaks** _(default)_ | none                  | kept as-is; those tokens keep their custom values                                              | toast "Undo"                          |
| **Apply — start fresh**                | none                  | cleared                                                                                        | toast "Undo" + auto revision snapshot |
| **Reset token / group / note**         | none                  | removes selected entries → falls back to preset                                                | toast "Undo"                          |
| **Save as my preset**                  | none                  | flattens `resolved tokens` into a new user preset; note then points to it with empty overrides | undo = delete preset                  |
| **Delete user preset in use**          | none                  | notes are _detached_: resolved tokens frozen into per-note overrides (no visual change)        | confirm dialog                        |

Every apply takes a **revision snapshot** first so any state is recoverable. The _customized_ dot UI is simply "token key exists in `overrides`".

### Built-in preset versioning

Built-ins are immutable data in code (`id` + `version`). Visual changes ship as a _new_ preset id, never silently altering existing notes.

### Readability guardrails

- Contrast checker on text/background token pairs; warnings in the inspector (not hard blocks).
- Clamp ranges for font size (8–96 px), line-height (1.0–3.0), margins (0–200 px).
- **Safe mode** (menu → "Reset appearance", shortcut `Ctrl+Alt+0`) switches the _app_ to default theme and temporarily renders the current note with the minimal preset without changing stored data.

## 9. Object layer architecture

```
.muse-page-wrapper  (zoom = CSS transform: scale(z))
 └─ .muse-page  (position: relative; width: pageWidth; min-height)
     ├─ <ObjectLayer layer="below">   z-index 0  (pointer-events: none unless Arrange mode)
     ├─ <EditorContent/>              z-index 1  (the text)
     └─ <ObjectLayer layer="above">   z-index 2  (pointer-events: auto on objects only)
```

- **Coordinates:** logical pixels relative to the page's top-left at 100% zoom; independent of text flow. Page height = max(text height, lowest object + margin, `minHeight`).
- **Interaction modes:** _Text mode_ (default; above-objects selectable, behind-objects inert) and _Arrange mode_ (`Esc`/toolbar toggle; all objects selectable, text read-only). This resolves the "click goes to text or object?" ambiguity.
- **Drag safety:** object drag uses Pointer Events with `setPointerCapture`; object roots have `user-select: none`, `touch-action: none`; `pointerdown` on handles calls `preventDefault()` so no text selection starts; the editor ignores events originating inside object nodes.
- **Selection model:** `selection: Set<id>` in an `objectsStore`; marquee selection; group transform for multi-select.
- **Commands:** every mutation (move, resize, rotate, z-order, duplicate, delete, lock, align) goes through `objectCommands` producing patches, which feed an **object undo stack** (see risk R3).
- **Text inside sticky/text boxes:** rendered statically; on double-click a _mini TipTap_ instance (limited extension set) mounts, then unmounts on blur — avoiding hundreds of live editors.
- **Z-order:** array order _within_ each layer (`below` / `above`); no numeric `z` ties to resolve.
- **Performance:** objects are memoized React components; during drag, only the dragged element's `transform` changes (no React re-render per mousemove); committed to the store on drag end.

## 10. State management

| Store          | Contents                                                                | Persistence                |
| -------------- | ----------------------------------------------------------------------- | -------------------------- |
| `uiStore`      | panel visibility/sizes, active inspector tab, mode (text/arrange), zoom | settings table (debounced) |
| `libraryStore` | collections tree, note list metadata, tags, filters                     | derived from DB via IPC    |
| `sessionStore` | open note working copy, dirty flag, revision, save status               | autosave → DB              |
| `objectsStore` | selection, undo stack for objects, drag state                           | part of session            |
| `themeStore`   | current app theme, user presets, favorites, preview-override            | settings / themes table    |

Server-state caching is intentionally simple (explicit refetch after mutations); no React Query in MVP.

## 11. Cross-cutting concerns

- **Errors:** typed error codes; React error boundaries around Editor, Gallery, and each panel; a failing preset renders a fallback rather than white-screening.
- **Logging:** `electron-log` to `logs/main.log` (rotated); no content of notes is logged.
- **Settings keys** are validated by Zod per key; unknown keys ignored.
- **Accessibility:** focus management for panels/modals, roving tabindex in lists, ARIA for handles ("Resize handle, top-left"), keyboard alternatives for every drag operation.
- **Performance budget tests:** a seeded 20,000-word note and a 200-object page are part of Phase 4/8 exit criteria.

## 12. Main technical risks

| #   | Risk                                                                     | Likelihood      | Impact   | Mitigation                                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------ | --------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **Native module (better-sqlite3) fails to package**                      | ~~Med~~ **Low** | High     | _Reduced in Phase 1:_ v13 ships N-API prebuilds; loads in Node and real Electron 44 (smoke-tested). Remaining check: the installed NSIS build (M1.2). Fallback: `node:sqlite` behind the same repository interface. |
| R2  | **Objects drift from text when text reflows** (they're page-anchored)    | High            | Med      | Accepted design limit in v1, documented to users; page `minHeight`; optional paragraph anchoring (C11) later.                                                                                                       |
| R3  | **Split undo history** (text vs objects) confuses users                  | High            | Med      | Focus-routed `Ctrl+Z` (editor focus → text history; arrange mode/object selection → object history), visible in status/toolbar; unified command stack evaluated post-MVP.                                           |
| R4  | **Click/drag conflicts** between text selection and objects              | High            | High     | Modes (§9), pointer capture, `user-select:none`, targeted e2e tests in Phase 8 checklist.                                                                                                                           |
| R5  | **IME / CJK input breaks** under custom node views or frequent re-render | Med             | High     | Keep editor DOM stable, test with Microsoft IME (Japanese, Pinyin) each editor phase.                                                                                                                               |
| R6  | **Rich-text schema evolution** breaks old notes                          | Med             | High     | `doc_schema_version` on every note; migration functions `v1→v2`; fixture notes in tests; unknown nodes preserved where possible.                                                                                    |
| R7  | **Data loss on crash/close**                                             | Low             | Critical | WAL, debounce+maxWait, close handshake, revision snapshots, daily auto-backup, "Error — retry" state keeps memory copy.                                                                                             |
| R8  | **Database corruption**                                                  | Low             | Critical | `PRAGMA integrity_check` on startup (quick_check), pre-migration backups, restore flow tested.                                                                                                                      |
| R9  | **Security regression** (loosened CSP, exposed IPC)                      | Med             | High     | Security checklist test suite (Playwright asserts `typeof require === 'undefined'`, `process` absent, forbidden navigation blocked), code review checklist.                                                         |
| R10 | **Preset UI feels cluttered / unreadable**                               | Med             | Med      | Guardrails (§8), per-preset "calm" decoration toggle, contrast warnings, safe mode.                                                                                                                                 |
| R11 | **CJK search** misses short queries                                      | Med             | Med      | FTS5 trigram + `LIKE` fallback for < 3 chars; test fixtures in JA/ZH.                                                                                                                                               |
| R12 | **Font licensing / size bloat** (CJK fonts are big)                      | Med             | Med      | OFL-only; subset by `unicode-range` (fontsource default); lazy-load font files; measure installer size each release.                                                                                                |
| R13 | **Scope creep**                                                          | High            | High     | MVP/Later split in `PRODUCT_SPEC.md`; each phase has a strict exit gate.                                                                                                                                            |
| R14 | **Unsigned installer** triggers SmartScreen warnings                     | High            | Low      | Documented; code signing certificate postponed to post-v1.                                                                                                                                                          |

## 13. Proposed folder structure

```
muse/
├─ docs/                       PRODUCT_SPEC · ARCHITECTURE · DATA_MODEL · ROADMAP · DESIGN_SYSTEM
├─ build/                      app icons, installer art (NSIS)
├─ resources/
│  ├─ licenses/                font & asset licenses
│  └─ stickers/                original SVG stickers (+ registry.json)
├─ scripts/                    dev utilities (seed data, verify-security, etc.)
├─ src/
│  ├─ shared/                  ← imported by main, preload AND renderer
│  │  ├─ ipc/                  channel names, request/response types, Zod schemas
│  │  ├─ model/                Note, Collection, Theme, SceneObject … TS types + Zod
│  │  └─ constants.ts
│  ├─ main/
│  │  ├─ index.ts              app lifecycle, single-instance
│  │  ├─ window.ts             BrowserWindow factory
│  │  ├─ security.ts           CSP, navigation, permissions, sender validation
│  │  ├─ protocol.ts           muse-asset://
│  │  ├─ db/
│  │  │  ├─ connection.ts
│  │  │  ├─ migrate.ts
│  │  │  ├─ migrations/        001_init.sql, 002_….sql
│  │  │  └─ repositories/      notes.ts, collections.ts, tags.ts, themes.ts, assets.ts, settings.ts, revisions.ts
│  │  ├─ ipc/                  register.ts + one file per domain
│  │  └─ services/             backup.ts, export.ts, assets.ts, fonts.ts, trash.ts
│  ├─ preload/
│  │  └─ index.ts              contextBridge → window.muse
│  └─ renderer/
│     ├─ index.html
│     └─ src/
│        ├─ main.tsx · App.tsx · routes.tsx
│        ├─ design-system/
│        │  ├─ tokens/         chrome.css, spacing, motion, z-index
│        │  ├─ primitives/     Button, IconButton, Input, Select, Slider, Switch, Tabs, Tooltip, Popover, Dialog, Toast, ColorPicker…
│        │  └─ icons/
│        ├─ themes/            ← the theme ENGINE
│        │  ├─ catalog.ts      token catalog (path, type, control, default, clamp)
│        │  ├─ resolve.ts · toCssVars.ts · contrast.ts
│        │  ├─ decor/          registry of dividers, bullets, corners, frames, patterns
│        │  └─ presets/        pixel-arcade.ts, trainer-quest.ts, …(10 files, pure data)
│        ├─ features/
│        │  ├─ shell/          rail, sidebar, inspector, status bar, title bar
│        │  ├─ home/ · library/ · gallery/ · customization/ · settings/ · trash/ · search/
│        │  ├─ editor/         EditorPage, toolbar, extensions/, nodeviews/
│        │  └─ objects/        ObjectLayer, objects/{Sticky,Sticker,Image,TextBox,Shape}, controller, commands
│        ├─ stores/
│        ├─ lib/               formatting, dates, debounce, a11y helpers
│        └─ assets/fonts/ patterns/
├─ tests/
│  ├─ unit/ · component/ · e2e/ · fixtures/ (sample notes, JA/ZH text, large doc)
├─ electron-builder.yml · electron.vite.config.ts
├─ tsconfig.json (+ node/web) · eslint.config.js · .prettierrc · .gitignore
└─ package.json
```

**Dependency rule:** `renderer → shared`, `main → shared`, `preload → shared`; **never** `renderer → main`. Enforced by ESLint `no-restricted-imports`.

## 14. Git & workflow

- `main` always runs; work on `phase-N/<topic>` branches, merged via PR (self-review checklist).
- Conventional commits (`feat:`, `fix:`, `docs:`, `chore:`).
- Tag at each phase exit: `v0.1.0-phase1`, …
- CI (GitHub Actions, Windows runner): install → lint → typecheck → unit tests → build (→ e2e smoke from Phase 2).
