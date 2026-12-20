# MUSE — phases (authoritative numbering)

This follows your project brief. Earlier internal milestone names (M2.1, "batch 1–3") all belong to Phase 2.

| Phase | Scope                                                                                        | Status                                                                       |
| ----- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 0     | Product specification, architecture, data model, design system, roadmap                      | ✅ Done                                                                      |
| 1     | Desktop foundation: Electron + React + TypeScript + Vite, secure IPC, SQLite, installer      | ✅ Done                                                                      |
| 2     | Design system and aesthetic gallery (14 art-directed aesthetics, Home, title bar, Paper/Ink) | ✅ Done — all three batches approved by you                                  |
| 3     | Rich-text note editor (TipTap) and basic note management                                     | ✅ Done — confirmed by you                                                   |
| 4     | Typography, colours, backgrounds and page customization (applying aesthetics to real notes)  | ✅ Done — tested and approved by you                                         |
| 5     | Movable, resizable and layered photos, stickers and sticky notes                             | 🚧 Built — 5a–5i delivered, awaiting your approval (see `PHASE_5_REPORT.md`) |
| 6     | Local persistence, search, recovery, export and remaining functionality                      | Planned                                                                      |
| 7     | Testing, polish and packaging of the Windows application                                     | Planned                                                                      |

Note: the SQLite layer already exists from Phase 1; Phase 6 integrates it fully (autosave, search, backup).

## Phase 3 batches

| Batch | Scope                                                                                                          | Status                                |
| ----- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| 1     | Notes data layer: document rules, repository, six `notes:*` IPC channels, tests                                | Delivered — not yet tested on your PC |
| 2     | TipTap editor, type tray, Ctrl+S and saved/unsaved tag, save-before-leaving, Notebooks ledger with New page    | Delivered — not yet tested on your PC |
| 3     | Delete with confirmation, favorites (ledger, editor, Favorites page), window-close protection, Phase 3 wrap-up | Delivered — not yet tested on your PC |

## Phase 4 batches

| Batch | Scope                                                                                                                 | Status                                |
| ----- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| 1     | Style data model: shared token catalog with specs, validator, `notes:save`/`get`/`list` carry appearance              | Delivered — not yet tested on your PC |
| 2     | Aesthetics on real notes: picker with live preview, apply (keep tweaks / start fresh), reset, ledger mark             | Delivered — not yet tested on your PC |
| 3     | Customization panel: typography, colour, page, details; per-property reset; page width; start a page from the gallery | Delivered — not yet tested on your PC |
| 4     | Saved presets, favorite aesthetics, accessibility and performance pass, regression tests, Home copy                   | Delivered — not yet tested on your PC |
