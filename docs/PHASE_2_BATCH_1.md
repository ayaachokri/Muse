# Phase 2 · Batch 1 — Design engine, "bindery" chrome, shelf & studio

> Status: **Implemented and verified in the dev/build pipeline** (158 unit tests, 38/38 end-to-end checks, lint + typecheck clean; every screen visually reviewed in light and dark).
> Batches 2 and 3 add the remaining 6 aesthetics and the Home redesign. Nothing here edits real notes — that is the editor phase.

## Design direction: "the bindery"

MUSE is a stationery workshop, not a dashboard. Surfaces are materials:

| Element        | Treatment                                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------------------------- |
| Sidebar        | A **bookcloth cover** (weave texture, stitched spine) with a foil-lettered title plate ("NOTEBOOK No. 001")      |
| Navigation     | **Index tabs** printed `01–05`. The open tab merges into the page with concave corners; hovering pulls a tab out |
| Buttons        | **Letterpress**: a hard offset edge that presses down on click                                                   |
| Cards / panels | Tight 4 px corners and a hard offset shadow, like cut paper (no soft rounded white cards)                        |
| Badges         | Square, monospaced **label-maker tags**                                                                          |
| Headers        | Mono eyebrow + a printed double rule                                                                             |
| Type           | Fraunces (display), Figtree (UI), **Space Mono** (labels)                                                        |
| Themes         | **Paper** (light) and **Ink** (dark), switchable and saved                                                       |

## What is functional vs preview

| Feature                                              | State                                                                                                                                                       |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App theme Paper / Ink (Settings + sidebar toggle)    | **Functional.** Saved in SQLite through a validated `settings:get` / `settings:set` channel                                                                 |
| The shelf (keyboard: ← → Home End)                   | **Functional** navigation between 8 aesthetics                                                                                                              |
| Specimen pages                                       | **Preview.** 3 art-directed (Cosmic Muse, Soft Minimalism, Pixel / Retro Gaming); 5 "draft" previews drawn by the generic `MiniPage`                        |
| Mix it (heading font, highlight color, sticky color) | **Functional preview, not saved.** Re-skins the specimen through the real token engine; changes **survive switching aesthetics**; "Start fresh" clears them |
| Notebooks, Favorites                                 | Honest empty states                                                                                                                                         |
| Applying an aesthetic to a note                      | **Not implemented** (needs the editor)                                                                                                                      |

## The theme engine (`src/renderer/src/themes/`)

- `catalog.ts` — every page token with type, default, group, label. Guarantees no token is ever undefined.
- `resolve.ts` — the cascade **defaults < preset < user overrides**, with `{token.ref}` expansion (cycle-safe), `withReadableText()` (auto-picks readable text for a new highlight/sticky color) and `resetTokens()`.
- `contrast.ts` — WCAG helpers, used by the UI and by tests.
- `fonts.ts` — bundled heading fonts with a **size factor** so swapping a font keeps headings the same apparent size (Press Start 2P is wide, Caveat is small).
- `presets/*.ts` — **one data file per aesthetic**; `presets/index.ts` is the shelf order. Adding an aesthetic = one file + one line.
- `toCssVars.ts` — tokens → `--muse-*` CSS variables.

Preset data holds no React and no CSS. Specimens are bespoke _illustrations_ (`features/aesthetics/specimens/`), but every color, font and size in them comes from tokens, which is why Mix it works on all eight.

## Accessibility & tests

- `tests/unit/chrome-contrast.test.ts` parses `tokens.css` and checks **22 color pairs in both themes** at WCAG AA (4.5:1 text, 3:1 focus ring), and that Paper and Ink define identical token sets. This fixed real failures from the previous build (faint text 3.2:1, badge colors 3.2–4.3:1).
- `tests/unit/aesthetics.test.ts` checks, for every aesthetic: only catalog tokens are used (typo guard), body/muted/heading/sticky/highlight contrast, **every named font is actually bundled**, palette validity.
- `tests/unit/themes.test.ts` covers the cascade, references, cycles, derived text colors, resets and font factors.
- `tests/unit/settings.test.ts` covers the settings repository and its IPC validation (unknown keys, bad values, wrong shapes).
- `scripts/smoke.mjs` (38 checks) now also clicks through the shelf, specimens, Mix it (including "kept when switching" and "Start fresh"), and verifies the theme is saved to the database, invalid settings are rejected, and no console errors occur.
- Roles: the shelf is a `tablist` (roving tabindex), the studio a `tabpanel`, the theme control a `radiogroup`.

## Files

**New:** `src/shared/model/settings.ts`, `src/main/db/settings.ts`, `src/renderer/src/themes/{types,catalog,contrast,resolve,fonts}.ts`, `themes/presets/*` (9 files), `app/ThemeProvider.tsx`, `design-system/primitives/Segmented.*`, `features/aesthetics/{Shelf,MaterialsPanel,MixPanel,Specimen}.tsx`, `Shelf.module.css`, `Studio.module.css`, `specimens/*` (Cosmic, SoftMinimal, PixelRetro + sprites), 4 test files.
**Changed:** tokens, fonts, base and primitive styles; Sidebar, navigation, AppShell, main.tsx; Settings and Home pages; IPC channels/contract/api/preload/register; `MiniPage`; `tsconfig.node.json`; smoke script; `DATA_MODEL.md`.
**Removed:** `features/aesthetics/presets.ts`, `AestheticCard.*`, `AestheticsPage.module.css`, `docs/PHASE_2_M2.1.md`.
**Dependencies added (dev, OFL fonts, Latin subsets):** `@fontsource/space-mono`, `@fontsource/instrument-serif`, `@fontsource-variable/instrument-sans`.

## Known limitations

- Five aesthetics are still draft previews; six more are not yet drawn (batches 2–3).
- Mix it offers three controls; fuller typography/color customization is a later phase.
- Home still uses the previous layout (the three identical principle cards) — redesign is in batch 3.
- Default Windows title bar (its brown tint clashes with the cover); a custom title bar is planned.
- Chinese and Japanese text relies on system CJK fonts; decorative titles with subsetted characters arrive with those aesthetics.
- Not yet verified on your PC; installer not rebuilt.
