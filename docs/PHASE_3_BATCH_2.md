# Phase 3 · Batch 2 — the editor, and a ledger of pages

You can now create a page, write in it with rich text, save it, leave it, and find it again. Needs Batch 1 applied first.

## What you can do

- **Notebooks** lists your pages as a printed-book ledger (title, dotted leader, date, excerpt, word count). **New page** creates one and opens it with the title focused.
- **The page** has a title, a rich-text body and a sticky "type tray" of keys:
  - headings 1–3, bold, italic, bulleted / numbered / check lists, links, code blocks, undo, redo;
  - Markdown shortcuts as you type: `# `, `## `, `### `, `- `, `1. `, `[ ] `, and three backticks.
- **Saving is explicit.** `Ctrl+S` or the Save key. A label-maker tag always says in words whether the page is _Saved 14:02_, _Unsaved changes_, _Saving…_, _Not saved_ or _Out of date_.
- **Leaving a page saves it first.** Going anywhere else (sidebar, Back, another page) saves automatically. If that save fails, you stay, nothing is lost, and a dialog offers _Try again_, _Stay on this page_ or _Leave without saving_ (focus starts on the safe one).
- **Links**: `Ctrl+K` (or the link key) opens a link bar. Select text first to link it, or select nothing to insert the address itself. Bare domains get `https://`, email addresses become `mailto:`. Only http, https and mailto are accepted. `Ctrl+click` opens a link.
- **If the same page was changed elsewhere** (rare), saving says _Out of date_ and offers _Keep my version_ or _Load the saved version_.

## Files

| Area         | Files                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| Editor       | `features/editor/`: `EditorPage`, `NoteEditor`, `Toolbar`, `LinkBar`, `SaveTag`, `icons`, + 3 stylesheets |
| Editor logic | `extensions.ts` (schema), `linkInput.ts`, `sessionReducer.ts` (save bookkeeping)                          |
| Notebooks    | `features/notebooks/`: `NotebooksPage` (changed), `NoteLedger`, `formatNoteDate`                          |
| Shared UI    | `design-system/primitives/Dialog` (+ export in `index.ts`)                                                |
| App          | `app/App.tsx` and `main.tsx`: `<HashRouter>` replaced by a data router (see below)                        |
| Config       | `tsconfig.node.json`: four pure files added to `include` so tests can import them                         |
| Tests        | `editor-schema`, `link-input`, `session-reducer`, `note-date` (33 new tests)                              |

## Decisions worth knowing

- **Router change.** Pausing a navigation to save first needs React Router's `useBlocker`, which only works in a "data router". `App.tsx` now builds the same routes with `createHashRouter`; `main.tsx` no longer wraps `<App />` in `<HashRouter>`. Routes and URLs are unchanged, plus `/notebooks/:noteId`.
- **The editor schema equals the save validator.** Quotes, rules, strike, underline and inline code are switched off in the editor, so it cannot produce something the database would refuse. `tests/unit/editor-schema.test.ts` runs the real editor in jsdom and checks this both ways.
- **Page colours.** The sheet uses local `--page-*` variables (mapped to MUSE's paper/ink tokens). Phase 4 will map each page's aesthetic onto them.
- **New dev dependencies**: `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-list` (all 3.32.0) and `jsdom` 28.1.0 (tests only; chosen because it supports your Node ≥ 22.12).
- **An empty page is kept.** "New page" creates the page immediately; if you leave without typing, an _Untitled page_ remains until you delete it (deleting arrives in Batch 3).

## Not in this batch

Delete, favorites and window-close protection (Batch 3). Timed autosave, crash recovery, search and export (Phase 6). Tables. Per-page themes (Phase 4).

## Needs your eyes

1. `Ctrl+click` on a link calls `window.open`; whether it opens in your browser depends on the window-open handler in `src/main/security.ts`, which I haven't seen.
2. Close the app with unsaved changes: **not protected yet** (Batch 3).
3. A dev-mode reload (`Ctrl+R`) with unsaved changes will lose them. Packaged builds have no reload.
