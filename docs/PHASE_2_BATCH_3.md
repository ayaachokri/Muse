# Phase 2 · Batch 3 — The last six aesthetics, the Home redesign and a custom title bar

> Status: **Implemented and verified in my build pipeline** (213 unit tests, 52/52 end-to-end checks, lint + typecheck clean; every specimen and the Home screen visually reviewed). **This completes Phase 2** (design system and aesthetic gallery). Not yet verified on your PC.

## The shelf is complete: 14 art-directed aesthetics

| New in this batch                               | Composition                                                                                                                                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Japanese Inspired** _(upgraded)_              | Vertical title in real Japanese type, a red hanko seal, genkō-yōshi manuscript grid, washi tape, sakura sticker, tall paper-strip note                                                     |
| **Art & Creative Studio** _(upgraded)_          | An abstract study held by masking tape, a gallery wall label, a colour-swatch strip, a brush-stroke divider                                                                                |
| **Computer Science / Digital Lab** _(upgraded)_ | A tabbed editor with line numbers, syntax colours, a +/- diff, a terminal with a blinking cursor                                                                                           |
| **Music Inspired** _(new)_                      | A generated album sleeve with a vinyl record peeking out, a numbered tracklist, a waveform strip, a ticket-stub note                                                                       |
| **Chinese Inspired** _(new)_                    | Ink-wash mountains with mist and a red sun, a vertical brush-calligraphy title, a red chop seal, a plum branch, an ice-crack lattice corner                                                |
| **Trainer Quest** _(new, fan-inspired)_         | Capsule-split header, original creature cards (two seen, four silhouettes), a badge case. **Original artwork only**; the Materials panel states it is not affiliated with any game company |

Earlier batches: Cosmic Muse, Soft Minimalism, Pixel / Retro Gaming, Sweet & Kawaii, Y2K, Ocean, Forest, Dark Academia.

## CJK text (Japanese and Chinese)

Decorative CJK text uses real fonts but bundles **only the glyph slices that contain the characters shown** (Shippori Mincho for the Japanese title, Ma Shan Zheng for the Chinese title): about **534 KB** instead of several MB. Everything else falls back to the system CJK fonts (Yu Mincho, KaiTi…). If you add other CJK text to a page later, it will use the system font unless that character is in a bundled slice.

## Home redesign

Replaced the three identical white cards and the status tiles:

- **World of the day** — a different aesthetic each day (deterministic), rendered large with the same specimen as on the shelf, on its own desk.
- **How MUSE will feel** — three different objects: a ruled index card, a yellow sticky note, a kraft luggage tag.
- **Where we are** — a taped, hand-ticked checklist on lined paper, using the project's 7-phase plan (see `PHASES.md`).

## Custom title bar

The default Windows title bar (brown, clashing with the green cover) is gone. The window is frameless; **Windows draws only the minimize / maximize / close buttons** over the page, colored to match the theme and updated when you switch Paper/Ink.

- Shared colors live in `src/shared/chrome.ts`; a test asserts they equal the theme's `--ui-bg` and that the symbols are readable (≥ 7:1).
- New validated IPC channel `window:applyTheme` (strict schema).
- The saved theme is read at startup so the window opens in the right colors with no flash.
- A 40 px invisible drag strip lets you move the window; the sidebar was lowered so nothing interactive sits under it.
- The menu bar stays hidden (press Alt).

## Hardening

- IPC request objects are now **strict**: unexpected extra keys are rejected, not silently dropped (`settings:get`, `settings:set`, `window:applyTheme`).

## Tests

- 213 unit tests: every aesthetic checked for catalog-only tokens, text/muted/heading/sticky/highlight contrast, bundled fonts, readable stage caption; fan-notice test; title-bar color sync; strict-IPC cases.
- 52 end-to-end checks in the real app: all 14 spines, every specimen opens with its own content, the fan notice, Mix it (kept across switching, start fresh), theme saved in the database, invalid IPC rejected, drag strip present, no console errors.

## Dependencies added (dev, SIL OFL, bundled)

`@fontsource/bebas-neue`, `@fontsource-variable/space-grotesk`, `@fontsource/ma-shan-zheng` (only 4 glyph slices used).

## Known limitations

- Everything on the shelf is a **preview**; applying an aesthetic to a real note arrives with the editor (Phase 3) and customization (Phase 4).
- The native title-bar buttons are drawn by Windows and could not be checked visually in my environment.
- Mix it has three controls; the vertical CJK titles do not follow a heading-font override.
- Not yet verified on your PC; installer not rebuilt.
