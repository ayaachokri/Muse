# Phase 4 · Batch 1 — a note's appearance, as data

Nothing changes on screen yet. This batch builds, tests and persists the data that Batch 2 (picking an aesthetic) and Batch 3 (customizing it) will drive.

## What a note's appearance is

```json
{
  "themeId": "dark-academia",
  "overrides": { "font.body.family": "'Spectral', Georgia, serif", "page.pattern": "grid" }
}
```

- `themeId` names a preset (`cosmic-muse`, `forest`…), or `muse.plain@1` for **no aesthetic** (the plain bindery paper every Phase 3 note has).
- `overrides` holds **only what the person changed**. Resetting one property deletes its key; the preset's value shows through again.
- It is stored in the existing `notes.style_json` column, apart from the content. **No database migration.**

The look of a page is resolved as: _catalog defaults < the preset < the person's overrides_ (your existing cascade, unchanged).

## No arbitrary CSS, by construction

An override is never free-form. Every key must be a catalog token, and its value must pass that token's spec:

| Kind      | Accepted                                                | Example                      |
| --------- | ------------------------------------------------------- | ---------------------------- |
| colour    | hex only (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`)      | `#2e7d32`                    |
| length    | a number of `cqw` inside the token's range              | `8cqw` (heading size 4–18)   |
| number    | a plain number inside the token's range                 | `600` (weight 300–900)       |
| font      | the exact stack of one of 22 bundled fonts              | `'Spectral', Georgia, serif` |
| enum      | one listed choice (pattern, frame, divider, bullet)     | `grid`                       |
| read-only | refused (sticky shadow is set by presets only, for now) |                              |

`url()`, `;`, `}`, `var()`, named colours, `rgb()`, unknown tokens, `__proto__` and extra fields are all refused. The same rules run in the main process when saving (the renderer cannot bypass them) and are what the Batch 2–3 controls are built from.

## Reading old or damaged data

Stored styles are read **leniently**: valid parts are kept, invalid parts dropped, and garbage becomes "no aesthetic". A damaged style can never stop a note opening. Unknown preset ids (a preset removed later) render with catalog defaults.

## What changed

| Area            | Files                                                                                                                                  |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Catalog (moved) | **new** `src/shared/model/tokenCatalog.ts`; `themes/catalog.ts` and `themes/fonts.ts` now re-export it                                 |
| Style model     | **new** `src/shared/model/noteStyle.ts` (types, validator, lenient reader, zod schemas)                                                |
| Notes model     | `src/shared/model/notes.ts`: notes carry `style`; summaries carry `themeId` and `tweakCount`; `notes:save` accepts an optional `style` |
| Repository      | `src/main/db/notes.ts`: saves and reads style; a save without `style` leaves it untouched                                              |
| Theme layer     | **new** `themes/noteTheme.ts`: `resolveNoteTokens`, `cqwToPx`, `toPageCssVars`, `describeNoteStyle`                                    |
| Smoke script    | `scripts/smoke.mjs`: 3 appearance checks added (this file also contains the Phase 3 fix)                                               |
| Tests           | **new** `note-style`, `note-theme`; extended `notes-repo`, `notes-ipc` (75 new tests)                                                  |

## Decisions worth knowing

- **The catalog moved to `src/shared/`.** Your ESLint rules forbid `main` from importing renderer code, and the main process must validate styles. `themes/catalog.ts` and `themes/fonts.ts` re-export it, so every existing import works. A throwaway test confirmed all **25** catalog tokens and all 13 heading fonts are field-for-field identical to your originals (I earlier said 27; that was a miscount).
- **Sizes stay in `cqw`**, as your presets write them. A real page converts at **1cqw = 4px** (`cqwToPx`), so body text comes out 12–26px on every preset, checked by a test.
- **Appearance saves through the same `notes:save`** as content and title, so Ctrl+S, leave-saves, the revision check and the close prompt will all cover it when Batch 2 wires the UI.
- **22 fonts** are selectable: your 13 heading fonts plus the 9 more your presets already use for body and labels. All are bundled and named in `fonts.css` (tested).
- A guard test checks every value in all 14 presets against its token's spec, so a future preset cannot drift out of what the controls can express.

## Not in this batch

Any visible change, the picker, preview, the customization panel, user presets, and the new catalog tokens (line height, margins, shadows…), which arrive with the controls that use them in Batch 3.
