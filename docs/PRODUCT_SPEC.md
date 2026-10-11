# MUSE — Product Specification

> Status: **Phase 0 draft — awaiting approval** · Platform: Windows 10/11 (x64) · Offline-first · Local data only

---

## 1. Vision

MUSE is a **creative digital notebook** in which every page can have its own personality. It is built for people who find existing note apps bland and restrictive.

### Guiding principles

1. **Presets inspire, the user decides.** Every aesthetic is a _starting point_. Any value a preset sets can be overridden individually, and overrides survive switching presets (see `ARCHITECTURE.md §8`).
2. **Writing comes first.** Decoration must never make text hard to write or read. The user can always choose "calm" over "rich".
3. **Always readable.** However heavily a page is customized, the _application chrome_ stays usable, and the editor warns about low-contrast choices.
4. **Your data is yours.** Everything is stored locally in open formats (SQLite + plain files) and can be exported at any time.
5. **Data-driven aesthetics.** One set of components, many looks. Presets are _data_ (tokens), never forked UI code.
6. **Never lose a note.** Autosave, revision snapshots, trash, and backups are core features, not extras.

## 2. Target users

| Persona                                | Needs                                                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **University student (primary — you)** | Long-form lecture notes, code blocks, tables, checklists, fast search, and the ability to make pages look like _theirs_. |
| **Creative journaler**                 | Scrapbook pages: stickers, photos, washi-tape shapes, handwriting-style fonts, free layout.                              |
| **Minimalist**                         | Elegant, quiet pages; wants the customization depth _available_ but hidden.                                              |

## 3. Glossary

| Term               | Meaning                                                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Note / Page**    | One document. Contains flowing rich text **and** a layer of free-positioned objects.                                                                         |
| **Collection**     | A notebook or folder that groups notes. Top-level collections render as "notebooks" with a cover. Max nesting depth: 3.                                      |
| **Preset (Theme)** | A named bundle of design-token values (colors, fonts, spacing, backgrounds, decoration choices). Built-in presets are immutable; users can create their own. |
| **Override**       | A sparse set of token values the user changed on top of a preset. Stored per note (and optionally per section).                                              |
| **Object**         | A free-positioned element on a page: sticky note, sticker, image, text box, shape.                                                                           |
| **Asset**          | An imported or bundled binary file (image, font). Stored content-addressed (SHA-256).                                                                        |
| **App theme**      | The look of the application chrome (sidebar, toolbars). **Independent** from page presets.                                                                   |

## 4. Feature specification

Priority: **M** = MVP (must) · **S** = should (MVP if time allows, otherwise v1.1) · **C** = could (later) · **W** = won't be in v1.

### A. Aesthetic page library

| #   | Requirement                                        | Pri | Acceptance criteria                                                                                                        |
| --- | -------------------------------------------------- | --- | -------------------------------------------------------------------------------------------------------------------------- |
| A1  | 10 built-in presets (see `DESIGN_SYSTEM.md §9`)    | M   | Each is pure token data and renders correctly in gallery and editor.                                                       |
| A2  | Gallery with **live** previews                     | M   | Each card renders a real mini page using the same renderer (not screenshots).                                              |
| A3  | Hover/click preview without applying               | M   | Preview writes nothing to disk; cancelling restores the exact previous state.                                              |
| A4  | Apply preset to a note                             | M   | Default mode keeps user overrides; "Start fresh" clears them. Both are undoable via toast. Note content is never modified. |
| A5  | Favorite presets                                   | M   | Favorites appear first in a "Favorites" row.                                                                               |
| A6  | Duplicate preset → editable user preset            | M   | Copy is fully independent (self-contained snapshot).                                                                       |
| A7  | Save current look as new preset                    | M   | Flattens _resolved_ tokens (preset + overrides) into a new user preset.                                                    |
| A8  | Rename/delete user presets                         | M   | Deleting a preset in use detaches notes to a frozen snapshot — they never change appearance silently.                      |
| A9  | Import/export preset (`.musetheme` JSON)           | S   | Round-trips without loss; imported data is schema-validated.                                                               |
| A10 | Default preset per collection                      | C   | —                                                                                                                          |
| A11 | Asset packs (user-provided sprite/sticker folders) | C   | Enables Pokémon-style fan content using the **user's own** assets.                                                         |

**Reset behavior (summary).** Reset is available at four levels: _single token_ (↺ beside any control), _group_ (e.g. "Typography"), _whole note → preset defaults_, and _global safe mode_. Customized tokens show a dot indicator.

### B. Typography and color customization

| #   | Requirement                                                                                                                                | Pri |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ | --- |
| B1  | Per **text role** (body, H1–H3, quote, code, caption): family, size, weight, italic, color, line-height, letter-spacing, paragraph spacing | M   |
| B2  | Inline formatting: font family, size, weight, italic, underline, strike, text color, highlight color                                       | M   |
| B3  | Block formatting: alignment, line spacing, paragraph spacing                                                                               | M   |
| B4  | **Sections**: container blocks with their own typography, colors, background, border, radius, padding                                      | M   |
| B5  | Page: background color/pattern/image, margins, border style, corner radius, padding                                                        | M   |
| B6  | Color picker with theme swatches, recent colors, hex/RGB/HSL input, eyedropper                                                             | M   |
| B7  | Typography preview (live specimen) in the customization panel                                                                              | M   |
| B8  | System fonts listed and usable; bundled OFL fonts available offline                                                                        | M   |
| B9  | Contrast checker with warnings (WCAG AA 4.5:1 body, 3:1 large text)                                                                        | M   |
| B10 | Import user font files (.ttf/.otf/.woff2)                                                                                                  | S   |

Colors may be stored as **literal** (`#c8372d`) or as a **theme reference** (`{color.accent}`). Picking from theme swatches stores a reference (so the color follows preset changes); picking a custom color stores a literal (so it never changes unexpectedly).

### C. Free-positioned creative elements

| #   | Requirement                                                                                    | Pri    |
| --- | ---------------------------------------------------------------------------------------------- | ------ |
| C1  | Object types: sticky note, sticker, image, text box, shape                                     | M      |
| C2  | Select (click), multi-select (Shift/marquee), move, resize, rotate with handles                | M      |
| C3  | Layering: bring forward/back, to front/back; objects can sit **above or behind** text          | M      |
| C4  | Duplicate (Ctrl+D), delete, lock/unlock                                                        | M      |
| C5  | Align/distribute, snapping guides, arrow-key nudging (Shift = 10px)                            | M      |
| C6  | Dragging never selects text or moves the caret; typing is never intercepted by object handling | M      |
| C7  | Per-object styling (fill, border, shadow, opacity, font where applicable)                      | M      |
| C8  | Preset-aware defaults (e.g. pixel preset → square corners, hard shadow)                        | M      |
| C9  | Sticker library (original, bundled, CC0/own-authored SVG)                                      | M      |
| C10 | Groups                                                                                         | S      |
| C11 | Anchor object to a paragraph (moves with text)                                                 | C      |
| C12 | Text wrapping around objects                                                                   | W (v1) |

### D. Rich-text editor (TipTap)

| #   | Requirement                                                          | Pri |
| --- | -------------------------------------------------------------------- | --- |
| D1  | Paragraphs, headings H1–H3                                           | M   |
| D2  | Bulleted, numbered lists; checklists                                 | M   |
| D3  | Tables (resize columns, add/remove rows & columns, header row)       | M   |
| D4  | Links, blockquotes, dividers                                         | M   |
| D5  | Code blocks with syntax highlighting (language selector; `lowlight`) | M   |
| D6  | Inline images (stored as assets)                                     | M   |
| D7  | Undo/redo                                                            | M   |
| D8  | Markdown-style shortcuts (`# `, `- `, `[] `, ` ` ```)                | M   |
| D9  | IME support (Japanese, Chinese input must not break)                 | M   |
| D10 | Slash menu (`/`) for inserting blocks                                | S   |

### E. Note management

| #   | Requirement                                                                       | Pri                    |
| --- | --------------------------------------------------------------------------------- | ---------------------- |
| E1  | Create, rename, edit, duplicate, delete                                           | M                      |
| E2  | Collections (nested), tags, favorites, pinned                                     | M                      |
| E3  | Search over titles and body text (substring, CJK-capable)                         | M                      |
| E4  | Autosave with visible status: _Saved · Saving… · Unsaved changes · Error — retry_ | M                      |
| E5  | Trash with restore; auto-purge after 30 days (configurable)                       | M                      |
| E6  | Revision snapshots (restore previous version of a note)                           | M                      |
| E7  | Local persistence (SQLite + asset files)                                          | M                      |
| E8  | Backup (single `.musebackup` zip) and restore                                     | M                      |
| E9  | Export note: Markdown, HTML, PDF; export all notes                                | M (MD, PDF) / S (HTML) |
| E10 | Automatic daily backup, keep last 7                                               | S                      |

### F. Personalization

| #   | Requirement                                                             | Pri |
| --- | ----------------------------------------------------------------------- | --- |
| F1  | App themes: Paper (light), Ink (dark), High-Contrast, + accent color    | M   |
| F2  | Sidebar width/density, collapsible panels, icon style choice            | M   |
| F3  | Settings area: Appearance, Presets, Fonts, Editor, Data & Backup, About | M   |
| F4  | **Safe mode / "Reset appearance"** always reachable (menu + shortcut)   | M   |
| F5  | Home-screen background customization                                    | S   |
| F6  | Command palette (Ctrl+K)                                                | S   |

## 5. MVP scope vs later enhancements

**MVP (v0.1 → v1.0)** — everything marked **M** above, delivered in the roadmap phases 1–12.

**v1.1 candidates** — preset import/export, user font import, groups, slash menu, command palette, auto-backup, HTML export, home customization.

**Later** — asset packs, default preset per collection, paragraph-anchored objects, drawing/ink tool, templates, wiki-links/backlinks, paginated "real notebook" pages, multi-window, auto-update, code signing, i18n of the UI, optional encrypted vault, optional sync.

**Explicitly out of scope for v1** — accounts, cloud sync, collaboration, AI features, mobile, macOS/Linux builds (code will stay portable, but only Windows is tested/packaged).

## 6. Screens and layout

### Application shell

```
┌──────────────────────────────────────────────────────────────────────────┐
│ ◈ MUSE        [ 🔍 Search notes…  Ctrl+K ]                  ─  ▢  ✕     │ title bar (custom overlay, Phase 2)
├────┬──────────────┬────────────────────────────────────┬─────────────────┤
│ 🏠 │ Notebooks    │  Untitled note          ● Saved    │ INSPECTOR       │
│ 📝 │  ▸ University│ ┌────────────────────────────────┐ │ [Page][Text]    │
│ 🎨 │  ▾ Journal   │ │  (page: themed surface)        │ │ [Object]        │
│ 🗑 │    · Trip    │ │  Heading                       │ │                 │
│ ⚙ │ Pinned       │ │  Body text … [sticker]         │ │ Preset: Dark    │
│    │ Tags         │ │  [sticky note]                 │ │ Academia  ▾     │
│    │              │ │                                │ │ Font · Color ·  │
│    │ + New note   │ └────────────────────────────────┘ │ Margins · …     │
├────┴──────────────┴────────────────────────────────────┴─────────────────┤
│ 312 words · Dark Academia · 100%                          Saved 14:02    │ status bar
└──────────────────────────────────────────────────────────────────────────┘
 rail     sidebar              workspace                        inspector
```

- **Rail**: Home · Notes · Gallery · Trash · Settings.
- **Sidebar**: collection tree, pinned, favorites, tags. Resizable, collapsible, density options.
- **Inspector** (right, collapsible): context-sensitive. _Page_ tab (preset + page tokens), _Text_ tab (role/inline/block formatting), _Object_ tab (selected object).
- **Floating toolbar** appears on text selection; **top editor toolbar** hosts block-level commands.

### Main screens

| Screen                  | Purpose                                                                                                                                                                                       |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Home**                | Distinctive landing: "continue writing" cards (each rendered in its own aesthetic), pinned notes, quick-create with preset picker, recent collections, gentle prompts. Not a plain dashboard. |
| **Notes browser**       | Grid (thumbnail of each page in its own style) or list view; sort/filter by tag, favorite, date.                                                                                              |
| **Editor**              | Themed page + object layer + toolbar + inspector. Zoom 50–200%. Focus mode (hides chrome).                                                                                                    |
| **Gallery**             | Live preview cards of all presets, filters (favorites, mine, categories), preview-on-current-note, apply dialog (keep tweaks / start fresh).                                                  |
| **Customization panel** | Inspector content + a full-screen "Theme Studio" for editing presets with live specimen page.                                                                                                 |
| **Trash**               | List of deleted notes, restore/delete forever, retention info.                                                                                                                                |
| **Settings**            | Appearance · Presets · Fonts · Editor · Data & Backup · About.                                                                                                                                |
| **Search**              | Overlay with instant results, snippets, filters.                                                                                                                                              |
| **First run**           | 3-step welcome: pick app theme, pick first preset, create sample note.                                                                                                                        |

## 7. Non-functional requirements

| Area                     | Target                                                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Startup**              | Window visible < 1.5 s on a mid-range PC; library ready < 3 s with 5,000 notes.                                                              |
| **Typing latency**       | No perceptible lag in a 20,000-word note; object dragging at 60 fps with ≤ 200 objects.                                                      |
| **Reliability**          | At most the last ~1 s of typing can be lost on a crash; no silent data loss on close (flush handshake).                                      |
| **Offline**              | 100% functional without a network; no telemetry. Fonts and stickers are bundled.                                                             |
| **Security**             | Electron hardening checklist in `ARCHITECTURE.md §5`.                                                                                        |
| **Accessibility**        | Keyboard-operable app chrome, visible focus, `prefers-reduced-motion` respected, UI zoom, AA contrast in app chrome, ARIA on custom widgets. |
| **Internationalization** | UI in English for v1; **content is full Unicode** (CJK, emoji, RTL basic), IME composition must work.                                        |
| **Data size**            | Note content ≤ 10 MB JSON; ≤ 2,000 objects/note; imported images ≤ 25 MB each.                                                               |
| **Distribution**         | NSIS per-user installer (`.exe`), no admin rights needed. Unsigned initially (SmartScreen warning expected).                                 |

## 8. Content and licensing policy

- **Fonts**: only SIL OFL / Apache-2.0 fonts are bundled; license files ship in `resources/licenses/`.
- **Stickers/illustrations/patterns**: authored originally for MUSE (or CC0) — each registry entry records its license.
- **Pokémon-inspired preset**: ships with a _generic_ "trainer-adventure" look (original shapes, red/white/blue palette, pixel UI feel). **No Nintendo/Game Freak/The Pokémon Company artwork, names, or logos are bundled.** Users may import their own images as ordinary assets; an in-app notice states MUSE is not affiliated with or endorsed by those companies.
- **Icons**: Lucide (ISC license) plus custom brand icons.

## 9. Decisions requiring your approval

| #   | Decision                                                                  | Recommendation                                                                                  |
| --- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| P1  | Page model: one **continuous scroll page** per note vs paginated A4 pages | Continuous page with fixed logical width. Pagination is a large complexity jump.                |
| P2  | Can objects sit **behind** text?                                          | Yes (M). Behind-objects are edited in "Arrange mode" to avoid click conflicts.                  |
| P3  | Is the preset bound **live** to a note or copied into it?                 | Live reference for user presets; built-ins are immutable. Detach-on-delete protects appearance. |
| P4  | Pokémon preset scope                                                      | Generic fan-inspired look + user asset import later (see §8).                                   |
| P5  | Windows version floor                                                     | Windows 10 (1809+) and 11, x64 only.                                                            |

## 10. MVP success criteria

1. You can install MUSE with a normal installer and use it for real lecture notes for a week without data loss.
2. Switching among all 10 presets on one note changes the look instantly while the content stays untouched, and customizations survive.
3. A scrapbook page with ≥ 20 objects can be built, saved, closed, and reopened identically.
4. Search finds English and Japanese/Chinese text.
5. A backup can be restored on a clean install and reproduces all notes, themes, and images.
