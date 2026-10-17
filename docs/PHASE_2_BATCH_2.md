# Phase 2 · Batch 2 — Five more art-directed aesthetics

> Status: **Implemented and verified in my build pipeline** (184 unit tests, 43/43 end-to-end checks, lint + typecheck clean; every specimen visually reviewed). Builds on Batch 1 (`PHASE_2_BATCH_1.md`).
> Still preview-only: nothing here edits real notes.

## What is new

The shelf now holds **11 aesthetics: 8 art-directed + 3 drafts**, with 3 more planned (Music, Chinese, Trainer Quest). Home counts them from the registry.

| Aesthetic                                | Composition (each is different)                                                                                                                                                      | Type                                          |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| **Sweet & Kawaii** _(upgraded)_          | Scrapbook collage: striped washi tape, a polaroid with a tiny illustration, a cloud-mascot sticker, heart checkboxes, handwritten notes                                              | Fredoka + Caveat                              |
| **Y2K** _(new)_                          | Overlapping bevelled OS windows with gradient title bars, a holographic CD-ROM, a segmented progress bar, a pixel cursor, a "NEW!" starburst                                         | Michroma + Pixelify Sans                      |
| **Ocean Inspired** _(new)_               | Four layered wave bands, a depth ruler in the margin, a tide line, a sea-glass sticky note (an irregular shape, not a rectangle), a scallop shell                                    | Young Serif + Nunito                          |
| **Forest Aesthetic** _(new)_             | A botanical plate: a pressed fern built leaflet-by-leaflet along a curved stem, numbered leader lines (frond / pinna / sori), torn paper edges, a wood-grain trail sign, a kraft tag | Spectral + Caveat                             |
| **Dark Academia / Vintage** _(upgraded)_ | A library catalogue card: ruled lines and a punched hole, typewriter fields, a return-by stamp, red-ink marginalia, an ink blot, wax seal and a pinned slip                          | IM Fell English + EB Garamond + Special Elite |

Remaining **drafts** (generic preview): Japanese Inspired, Art & Creative Studio, Computer Science / Digital Lab.

## Engine changes

- 5 more presets as data files (`themes/presets/*`); registry order is art-directed first, then drafts.
- `fonts.ts` now offers **12** heading fonts in Mix it (added Spectral, Young Serif, IM Fell English, Michroma) with size factors, so any swap keeps headings a similar size.
- **Readable stage captions:** the caption under each specimen is now computed from the desk color (`bestTextColor`) instead of a fixed mix, which had been unreadable on dark desks (found during visual review). A test covers every aesthetic.

## Fonts added (SIL OFL, Latin subsets only)

`@fontsource/michroma`, `young-serif`, `spectral`, `im-fell-english`, `eb-garamond`, `special-elite`, `@fontsource-variable/nunito`. (7 packages; about 0.4 MB more, bundled — no network use at runtime.)

## Tests

- Every aesthetic is automatically checked for: catalog-only tokens, body / muted / heading / sticky / highlight contrast, **bundled fonts**, palette validity, and a readable stage caption (184 unit tests in total).
- Smoke test (43 checks) now opens each new specimen on the shelf and confirms it is art-directed, in addition to the Batch 1 checks.

## Known limitations

- 3 aesthetics are still generic drafts; 3 more are not drawn yet (batch 3).
- Home still has the previous layout (batch 3).
- Default Windows title bar; custom title bar still planned.
- Mix it has three controls; deeper customization is a later phase.
- Not yet verified on your PC.
