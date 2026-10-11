# MUSE — Development Roadmap

> Status: **Phase 0 draft — awaiting approval**

Each phase ends with an **exit gate**: everything in its checklist passes, code is committed and tagged, and you approve before the next phase starts. No phase is "done" if a feature is only visually mocked.

## Dependency map

```
P0 Blueprint
 └─ P1 Desktop foundation ──┬─ P2 Design system & shell
                            └─ P3 Notes data layer ─┐
                                 (needs P1)          ├─ P4 Editor core + autosave
                            P2 ──────────────────────┘        │
                                                              ├─ P5 Editor blocks (lists, tables, code, images)
                                                              ├─ P6 Theme engine + gallery  (needs P2, P4)
                                                              │      └─ P7 Customization & sections (needs P5, P6)
                                                              └─ P8 Object layer (needs P4, P6)
                                  P9 Search & organization polish (needs P3, P4)
                                  P10 Backup / export / recovery (needs P3, P5, P8)
                                  P11 Preset library completion & assets (needs P6, P7, P8)
                                  P12 Hardening, packaging, docs (needs all)
```

## Phase summary

| Phase | Name                      | Goal                                                                              | Size* |
| ----- | ------------------------- | --------------------------------------------------------------------------------- | ----- |
| 0     | Blueprint                 | These five documents                                                              | S     |
| 1     | Desktop foundation        | Secure Electron + Vite + React + TS + SQLite running, packaged once               | M     |
| 2     | Design system & app shell | Tokens, primitives, shell layout, app themes                                      | M     |
| 3     | Notes data layer          | Collections, notes, tags, trash via IPC; library UI                               | M     |
| 4     | Editor core + autosave    | TipTap basics, save status, revisions, close-flush                                | L     |
| 5     | Editor blocks             | Checklists, tables, code highlighting, quotes, dividers, links, images            | M     |
| 6     | Theme engine + gallery    | Token pipeline, 3 pilot presets, live gallery, apply/reset behavior               | L     |
| 7     | Customization             | Typography/color inspector, sections, color picker, contrast checks, user presets | L     |
| 8     | Object layer              | Sticky/sticker/image/textbox/shape with full transform behavior                   | XL    |
| 9     | Search & organization     | FTS search, pinned/favorites/filters, notes grid with live thumbnails             | M     |
| 10    | Backup, export, recovery  | `.musebackup`, restore, Markdown/PDF/HTML export, trash retention                 | M     |
| 11    | Preset & asset completion | All 10 presets, sticker library, asset import polish, home screen                 | L     |
| 12    | Hardening & release       | Perf, a11y, security audit, installer, user docs                                  | M     |

\*S ≈ days · M ≈ 1–2 weeks · L ≈ 2–3 weeks · XL ≈ 3–4 weeks of part-time student work. Estimates are relative guidance, not promises.

---

## Phase 1 — Desktop foundation

**Goal:** a hardened, empty-but-real desktop app with a working SQLite round trip, installable once.

**Deliverables**

- Repo scaffold (electron-vite, React, TS strict, ESLint, Prettier, Vitest, `.gitignore`), exact versions pinned.
- Secure `BrowserWindow` + CSP + navigation/permission lockdown + single-instance.
- Preload `window.muse` with `app.info` and a `db.health` test method.
- `src/shared/ipc` with Zod validation and result envelope.
- SQLite connection, WAL, migration runner, `001_init.sql` (schema from `DATA_MODEL.md`).
- `muse-asset://` protocol skeleton (hash lookup, 404 otherwise).
- Minimal renderer page proving the bridge (shows app/DB version).
- GitHub repo + CI (lint, typecheck, test, build).
- **Packaging spike:** `npm run dist` produces an NSIS installer; install it, launch, confirm DB is created in `%APPDATA%/MUSE`.

**Depends on:** nothing (Node.js LTS, Git installed).

**Test criteria**

- `npm run dev` opens a window; `window.muse.app.info()` returns version data.
- In DevTools console: `typeof require === 'undefined'`, `typeof process === 'undefined'`.
- Navigating to an external URL or `window.open` is blocked.
- Sending a malformed IPC payload returns `{ ok:false, error.code:'VALIDATION' }`, not a crash.
- Unit tests: migration runner (fresh DB → `user_version` correct; re-run is no-op), repository smoke.
- Installer builds, installs, runs, and creates `muse.db` — **R1 retired** (already reduced: native binary verified in Node and Electron).

## Phase 2 — Design system & app shell

**Deliverables:** chrome tokens (`--ui-*`), Paper/Ink/Contrast app themes, primitives (Button, IconButton, Input, Select, Switch, Slider, Tabs, Tooltip, Popover, Dialog, Toast, Menu, ScrollArea), Lucide icon wrapper, shell (title bar overlay, rail, resizable collapsible sidebar, workspace, inspector, status bar), routing skeleton for Home/Notes/Gallery/Trash/Settings, a **component showcase page** (dev-only) to test states and themes, basic Playwright smoke test.

**Depends on:** P1. **Test:** keyboard-only navigation across the shell; focus rings; app theme switch persists (settings table); `prefers-reduced-motion` honored; showcase displays every state (hover/focus/active/disabled) in all three app themes; axe-core (a11y) check has no critical issues.

## Phase 3 — Notes data layer & library

**Deliverables:** repositories + IPC for collections, notes, tags, trash; library store; sidebar tree (create/rename/move/delete collections); notes list (title-only for now; no editor); create/rename/duplicate/trash/restore/purge; pin/favorite; trash screen.

**Depends on:** P1 (+P2 for UI). **Test:** CRUD unit tests with in-memory SQLite; nesting depth rule; deleting a collection moves notes to "Unfiled" (not lost); 5,000-note seed loads < 3 s; trash restore returns note to its collection (or Unfiled if gone).

## Phase 4 — Editor core + autosave

**Deliverables:** TipTap with paragraphs, H1–H3, bold/italic/underline/strike, bulleted/numbered lists, links, undo/redo; Markdown shortcuts; `sessionStore`; autosave pipeline with visible status; optimistic revision check; close flush handshake; interval revision snapshots + "Version history" panel (restore); word count; default neutral page styling.

**Depends on:** P2, P3. **Test:** type → status goes Unsaved → Saving → Saved; kill process during typing → at most ~1 s lost; rapid typing for 60 s makes ≤ 12 saves (max-wait rule); stale-revision save is rejected and surfaces a conflict dialog; **Japanese and Chinese IME composition** works; 20,000-word fixture stays responsive; version restore creates a `pre-restore` snapshot.

## Phase 5 — Editor blocks

**Deliverables:** checklists, tables (toolbar + column resize), blockquote, divider, code blocks with language picker + lowlight highlighting, link edit popover (scheme allow-list), inline images via asset import (drop/paste/dialog), slash menu (stretch).

**Depends on:** P4 (assets service from P3/P10-lite). **Test:** every block round-trips through save/reopen unchanged; pasting HTML with `<script>`/`javascript:` links is neutralized; 10 MB image rejected with clear message; duplicate image import dedups to one file; tables survive copy/paste from a web page reasonably.

## Phase 6 — Theme engine + gallery

**Deliverables:** token catalog, `resolveTokens`, `toCssVars`, decor registry (dividers, bullets, corners, frames, patterns — initial subset), page renderer using variables only, **3 pilot presets** (Quiet Paper, Pixel Arcade, Dark Academia — picked to stress different parts of the system), Gallery with _live_ preview cards, apply dialog (keep tweaks / start fresh), undo toast, revision snapshot on apply, favorites, per-note `style_json` persistence, Theme-aware editor styling (headings, lists, quotes, code, tables, checklists).

**Depends on:** P2, P4 (P5 for full block coverage). **Test:** switching presets never alters `content_json` (assert in test); preview-then-cancel leaves DB untouched; a preset referencing a missing font falls back gracefully; app chrome unaffected by any preset; snapshot/undo restores previous look exactly; a unit test proves resolution order (defaults < preset < overrides).

## Phase 7 — Customization

**Deliverables:** Inspector Page tab (page tokens, margins, borders, radius, background/pattern), Text tab (role typography, inline font/size/color/highlight, alignment, line & paragraph spacing), system-font listing + bundled fonts + live typography specimen, color picker (swatches incl. theme refs, hex/RGB/HSL, recent, eyedropper), per-token ↺ reset and group/note reset, "customized" indicators, **Section** node (local token overrides), contrast checker + warnings, Save-as-preset, duplicate/rename/delete presets, safe mode.

**Depends on:** P5, P6. **Test:** change a color → persists → survives preset change when "keep tweaks"; theme-ref color follows preset change while literal color doesn't; section styles scope correctly (siblings unaffected); out-of-range values clamp; deleting an in-use user preset detaches notes without visual change; safe-mode shortcut restores a readable UI from any state.

## Phase 8 — Object layer

**Sub-milestones:** (8a) spike: Moveable vs custom transform controller with zoom + rotation → decision recorded; (8b) object model, store, rendering for all five kinds, add/delete/duplicate; (8c) move/resize/rotate/multi-select/marquee; (8d) layering (above/below), Arrange mode, lock/unlock, align/distribute, snapping, keyboard nudge; (8e) sticky/text box inline editing via lazy mini-TipTap; (8f) image/sticker insertion, undo/redo for objects; (8g) persistence and performance tuning.

**Depends on:** P4, P6 (P7 for style inspector). **Test:** dragging an object never selects text or moves the caret; typing is unaffected when an object is selected in Text mode; rotate-then-resize behaves correctly at zoom 50/100/200%; 200-object page drags at ~60 fps; objects reopen at identical positions; locked objects can't be moved but can be selected/unlocked; z-order commands are consistent; focus-routed undo works as documented; every drag action has a keyboard equivalent.

## Phase 9 — Search & organization

**Deliverables:** FTS5 trigram index + LIKE fallback, search overlay with snippets, filters (tag, collection, favorite), notes grid with live-rendered thumbnails (cached), sorting, drag-to-collection, tags management UI.

**Test:** English, Japanese, Chinese fixtures; 1–2 character CJK queries work; renamed/trashed/restored notes update the index; reindex command rebuilds from `notes`.

## Phase 10 — Backup, export, recovery

**Deliverables:** `.musebackup` create/restore with manifest + checksums, auto daily backup (keep 7), Markdown / HTML / PDF export (single + all), import `.musebackup`, trash retention job + asset GC, startup `quick_check` with recovery prompt, pre-migration backup.

**Test:** backup → wipe userData → restore → all notes, themes, images identical (hash comparison); corrupt archive is rejected safely; PDF export preserves theme look (fonts embedded) for 3 presets; Markdown export of tables/checklists/code is valid.

## Phase 11 — Preset & asset completion

**Deliverables:** remaining 7 presets, original sticker library (≥ 60 stickers across themes with license registry), decor registry completion, sample pages for gallery, distinctive Home screen, onboarding, user font import (stretch), `.musetheme` import/export (stretch).

**Test:** each preset passes a visual regression snapshot and the contrast audit for its default text pair; gallery loads < 1 s; no bundled asset lacks a license entry.

## Phase 12 — Hardening & release

**Deliverables:** performance pass against budgets, accessibility audit (keyboard, contrast, screen-reader labels, reduced motion), security audit against the checklist (+ Electron fuses), crash-recovery testing, installer polish (icon, name, uninstall behavior that keeps/asks about user data), user guide, `README.md`, `CONTRIBUTING`/dev docs, changelog, v1.0.0 tag and GitHub release.

**Test:** fresh-VM install/uninstall; upgrade over a previous version keeps data (migrations); 7-day dogfooding log with zero data-loss incidents; all e2e tests green on CI.

---

## Cross-phase rules

- **Definition of done:** works in the packaged build (not just dev), has tests where logic exists, passes lint/typecheck, and is documented in the phase summary.
- **Phase-end report** always includes: what was built · files created/changed · commands to run · test checklist · known limitations · next milestone.
- **No silent placeholders.** Anything stubbed is labeled "Not implemented yet" in the UI and listed under known limitations.
- **Preserve working code.** Refactors are explicit and tested; I will not rewrite functioning modules without saying so.
- **Debugging protocol:** if something fails, we diagnose (logs → minimal repro → fix → regression test) before moving on.

## Recommended implementation order & first milestone

1. **P1 → P2 → P3** (foundation, shell, data) — gives a real app you can click through.
2. **P4 → P5** (editor) — now it's a usable note app.
3. **P6 → P7** (themes, customization) — now it's _MUSE_.
4. **P8** (objects) — the creative centerpiece, deliberately after themes so objects inherit tokens.
5. **P9 → P10 → P11 → P12** — search, safety net, content, release.

### First implementation milestone: **M1.1 — "Hello, secure Muse"** (start of Phase 1)

A runnable app where:

1. `npm install && npm run dev` opens a window titled MUSE.
2. The renderer displays app version and "DB OK (schema v1)" obtained **through** the preload bridge → validated IPC → SQLite.
3. Security checklist items from `ARCHITECTURE.md §5` that apply at this stage are covered by an automated test.
4. Work is committed on `phase-1/foundation` with a first CI run.

Packaging (installer spike) closes Phase 1 as milestone M1.2.
