# Phase 4 · Batch 4 — your own presets, favorite aesthetics, and the wrap-up

You can now keep a look you made, put it on any page, and ribbon the aesthetics you love. This batch also closes Phase 4: an accessibility audit, a performance check, and the fixes they turned up. Needs Batches 1–3 applied first.

## Saved presets ("My presets")

- **Save as preset…** is in the Customize footer. It keeps the page's whole current look (every customizable property, your tweaks included) under a name you choose. Your text is not touched and the page stays as it is.
- **My presets** sits under the shelf in the Aesthetic tab, as label tags with a mini spine in each preset's own colours. Choose one to preview it; **Apply** puts it on the page, exactly like a built-in aesthetic (keep my tweaks / start fresh still applies).
- **Delete preset…** explains what will happen, with the real number of pages using it. **Deleting never changes how a page looks**: each page that used it keeps the preset's values as its own tweaks. The page you have open catches up without becoming "unsaved".
- A preset is a **self-contained snapshot**. It does not follow the aesthetic it started from, so nothing else you change can alter it.
- The Notebooks ledger shows a saved preset's name on pages that use it.

## Favorite aesthetics

- A **ribbon** toggle sits beside an aesthetic's name in the gallery and in a page's picker, using the same mark as a page's ribbon. It works for built-in aesthetics and for your own presets.
- Favorited spines (and preset tags) show a ribbon.
- **Favorites** now has a **Favorite aesthetics** strip: each is one tap from **Start a page**, which opens a new page already in that aesthetic.

## How it stays safe

- A preset's values go through the **same validator as a page's tweaks**: hex colours, bounded numbers, allow-listed fonts and choices. No free-form CSS can be stored, so a preset cannot smuggle any in.
- Deleting a preset is **one database transaction**: if any step fails, no page and no preset has changed (tested by breaking the last step on purpose).
- Detaching a page on delete is appearance-only. It does not bump the page's revision or edit time, so it can never cause a save conflict or reorder the ledger.
- The in-app detach and the database detach follow the same rule, and a test proves they give identical results.

## Data

- **No migration.** The `themes` and `theme_favorites` tables already existed in `001_init.sql`.
- Four new channels: `themes:list`, `themes:create`, `themes:delete`, `themes:setFavorite`. Up to 100 presets; names are 1–60 characters on one line.
- Favorites for built-in aesthetics are stored by slug; for presets, on the preset's row.

## Also fixed in this batch

| Found by                         | Problem                                                                                                     | Fix                                                                    |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Accessibility audit (axe)        | Sidebar numbers measured 3.67:1 in Paper (minimum 4.5:1), on every screen                                   | Numerals are now 95% opacity (about 5:1). Ink was already fine.        |
| Testing in the real app          | Pressing Escape in the **Reset all tweaks** dialog also closed the whole Customize dock behind it (Batch 3) | Escape now closes only the dialog. Covered by a smoke check.           |
| Reading the code                 | The Home roadmap still said Phase 3 was "next up"                                                           | Phases 1–4 show as done, Phase 5 as next up. Covered by a smoke check. |
| Performance check at 100 presets | The dock re-computed all 100 presets' swatch colours on every render                                        | Colours are computed once per preset. Long tasks fell from 3 to 1–2.   |

## Accessibility audit

axe-core 4.14 was run against the real app in Electron, in **Paper and Ink**, on every new or changed screen: Notebooks ledger, Favorites with the strip, the gallery with ribbons, the picker, the Customize pane, and both dialogs.

- **All new components report zero violations**: My presets tags, the favorites strip, the ribbon toggles, the Save as preset dialog, and the Delete preset dialog.
- To check the remaining findings were not introduced here, the **same audit was run on the original Batch 3 build**. It reports the identical findings at identical counts, so Batch 4 added none.
- Fixed: the Paper sidebar contrast (above). After the fix, no colour-contrast violations remain in either theme.

**Still open, all from earlier phases (listed for the Phase 7 accessibility pass):**

| Finding (axe rule)            | Where                                  | Count | Why                                                                                      |
| ----------------------------- | -------------------------------------- | ----- | ---------------------------------------------------------------------------------------- |
| `label-content-name-mismatch` | Gallery and picker spines              | 14    | A spine's name differs from its printed text (the number and the short spine label)      |
| `label-content-name-mismatch` | Editor toolbar buttons                 | 18    | Buttons read "H1" but are named "Heading 1"; voice control users would say what they see |
| `heading-order`               | Picker name and Customize group titles | 1     | The dock uses `h3` headings with no `h2` above them                                      |

## Performance check

A ~14,000-word page (360 paragraphs, headings and lists) in Dark Academia, with all 14 aesthetics previewed in turn, typing at the end of the page, run on the **original Batch 3 build and the current build** in the same environment.

| Measure                                  | Batch 3 (before) | Now, no presets | Now, 100 presets |
| ---------------------------------------- | ---------------- | --------------- | ---------------- |
| Typing, median per keystroke             | 17 ms            | 17 ms           | 17 ms            |
| Preview an aesthetic, median             | 56–66 ms         | 48–60 ms        | 35–38 ms         |
| Preview an aesthetic, worst (Art Studio) | 162–164 ms       | 119–126 ms      | 76–121 ms        |
| Open the picker                          | 52–56 ms         | 58–66 ms        | 69–93 ms         |

Typing with the dock open previewing a built-in aesthetic and the identical saved preset gave the same result (90th percentile 17–27 ms, no frame over 50 ms).

**Read these honestly:**

- This was measured in a **sandbox without a GPU**, so absolute numbers will differ on your PC. Only the before/after comparison means anything, and it shows no regression.
- One earlier run showed a typing 95th percentile near 80 ms at 100 presets. Controlled tests (dock closed, open, row hidden, built-in vs saved) **could not reproduce it**, so it is treated as a measurement artefact, not a cause I can name.
- Opening the picker with 100 presets costs roughly 10–30 ms more. Nothing was measured on your hardware.

## What changed

| Area      | Files                                                                                                                         |
| --------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Shared    | **new** `shared/model/userTheme.ts`; `shared/ipc/{channels,contract,api}.ts`                                                  |
| Main      | **new** `main/db/themes.ts`; `main/ipc/register.ts`; `preload/index.ts`                                                       |
| Resolver  | `themes/noteTheme.ts` (saved presets, snapshot, detach, request builder)                                                      |
| Presets   | **new** `features/presets/` (provider, state, save/delete dialogs, favorite toggle, swatch colours)                           |
| Editor    | `AppearanceTray`, `CustomizePanel`, `MyPresets` (new), `useAppearance`, `NoteEditor`                                          |
| Gallery   | `Shelf` (ribbon), `AestheticsPage`, `MaterialsPanel`                                                                          |
| Favorites | **new** `FavoriteAesthetics`; `FavoritesPage`                                                                                 |
| Elsewhere | `notebooks/AestheticMark` (names a saved preset), `home/HomePage`, `app/Sidebar.module.css`, `main.tsx`, `tsconfig.node.json` |
| Tests     | **new** `user-themes`, `user-theme-resolve`, `presets-state`, `use-appearance-detach`; `scripts/smoke.mjs`                    |

## Tests

- **651 unit tests** (565 before this batch): validation, repository, delete-detach, favorites, snapshot reproducing the look of **all 14 aesthetics**, and the in-app detach matching the database detach.
- **93 smoke checks** in the real app (71 before): the whole lifecycle of save, apply, ledger, delete and favorites, plus Escape in both dialogs.

## Known limitations

- **No rename or edit-in-place for a preset yet.** To change one, apply it, adjust, and Save as preset again (then delete the old one).
- **Plain paper's three system fonts** (Georgia, Segoe UI, Consolas) cannot be stored in a preset, because presets may only hold MUSE's bundled fonts. A preset saved from plain paper leaves those three unset, so they still show the same system fonts. The page looks identical.
- **The sticky-note shadow** is read-only until sticky notes arrive in Phase 5, so presets cannot carry it. A decision is needed there.
- **Borrow a palette** lists the built-in aesthetics only, not your own presets.
- A favorited aesthetic that a later version stops shipping is ignored on display, not removed.
- The three accessibility findings above, from earlier phases.
- The performance figures were not measured on your PC.

## Try it

1. Open a page, choose **Customize**, change a colour, then **Save as preset…**.
2. In the **Aesthetic** tab, click your tag, **Apply**, and **Save** the page. The Notebooks list should show the preset's name.
3. Delete the preset. The page must look exactly the same, and the save tag must not turn to "Unsaved".
4. Ribbon a few aesthetics in the gallery, open **Favorites**, and press **Start a page** on one.
5. Close and reopen MUSE: your presets and ribbons should still be there.
