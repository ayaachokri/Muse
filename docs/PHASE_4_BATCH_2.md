# Phase 4 · Batch 2 — an aesthetic on a real page

Any page can now be dressed in one of the 14 aesthetics. You see it live on your own text before you commit. Needs Batch 1 applied first.

## How it works

1. Open a page and press the **spines** mark at the top right (next to the ribbon and the bin). A **dock** rises from the bottom of the window with the shelf of 14 notebooks, plus a **Plain paper** slip for no aesthetic.
2. Pick a spine (or use the arrow keys). The page above restyles **immediately, as a preview**: nothing is applied, saved or marked unsaved. The dock says so.
3. **Apply** makes it the page's look. The tag then reads _Unsaved changes_; **Ctrl+S** (or leaving the page, or the close prompt) stores it, exactly like your text.
4. **Cancel**, **Esc** or closing the dock throws the preview away. Focus returns to the spines mark.

### What happens to a page's own tweaks

Pages can carry tweaks (Batch 3 will let you make them from the panel). The rule is explicit:

| You choose                   | What happens                                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Keep my tweaks** (default) | Only the aesthetic changes; your tweaks come along, so your own font or highlight colour stays yours. |
| **Start fresh**              | The tweaks are cleared; the page looks exactly like the aesthetic.                                    |
| **Reset my tweaks**          | Keeps the current aesthetic, drops the tweaks.                                                        |

The choice is previewed live too. Your text is never touched by any of it.

## What a real page gets

One generic stylesheet (`ThemedPage.module.css`) paints all 14 from the page's `--muse-*` variables, with no per-aesthetic component. A page gets the aesthetic's **materials**: heading and body fonts, colour palette, background pattern (9), frame (5), title divider (6), bullet glyph, corner radius, and the desk colour behind the page. The picker lists exactly these ("Gives your page…").

The gallery's bespoke illustrations (Cosmic's star-chart ring, Pixel's HP bar and inventory, sticky notes) are **not** part of a real page. Richer ornaments arrive with Phase 5's stickers and objects.

## Readability is guaranteed, not hoped for

Your presets read well as text (body ≥ 7.5:1, muted ≥ 5:1) but several accents are decorative: Sweet & Kawaii 2.2:1, Y2K 2.6, Ocean 2.6, Art Studio 2.2. Used raw as link colour they would fail. So a real page derives its link colour from the accent, nudging it toward the text colour **only as far as needed** for 4.5:1 (a good accent is kept exactly), always underlined. Bullet and checkbox marks get at least 3:1; checkbox ticks pick black or white. A test checks all 14 aesthetics.

## Layout changes you will notice

- The **saved/unsaved tag and Save button moved into the toolbar** (right end), and the **word count moved to the line under the page**. They used to sit inside the paper, where they would be unreadable on a dark aesthetic.
- A page with **no aesthetic looks exactly as in Phase 3** (ledger margin rule, double rule under the title). A page with an aesthetic drops those and uses the aesthetic's own frame and divider.
- On a short window the dock hides its description so the page stays visible.

## Ledger

Each row shows a small notebook spine in the aesthetic's colours, its name, and "N tweaks". A page whose aesthetic no longer exists shows a hatched spine and "Aesthetic unavailable"; it still opens, drawn with default settings.

## What changed

| Area    | Files                                                                                                                                  |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Picker  | **new** `features/editor/AppearanceTray.tsx` (+css), `useAppearance.ts`                                                                |
| Page    | **new** `features/editor/ThemedPage.module.css`; `NoteEditor.tsx` and its css (desk, sheet, status), `Toolbar.tsx` (+css), `icons.tsx` |
| Themes  | `themes/noteTheme.ts`: apply rule, reset, readable colours, `toPageStyle`, `describeMaterials`                                         |
| Ledger  | **new** `features/notebooks/AestheticMark.tsx` (+css); `NoteLedger.tsx` (+css)                                                         |
| Gallery | `features/aesthetics/Shelf.tsx` (+css): optional `compact` size and a keyboard fallback. **The gallery itself is unchanged.**          |
| Config  | `tsconfig.node.json`: `useAppearance.ts` added to `include` (so a test can import it)                                                  |
| Smoke   | `scripts/smoke.mjs`: 4 picker checks added                                                                                             |
| Tests   | `use-appearance`, `themed-page-css` (new); `note-theme` extended (53 new)                                                              |

No new packages, no database change.

## Not in this batch

Making tweaks (fonts, colours, spacing…), the customization panel, new catalog tokens, user presets and favorite aesthetics: Batches 3 and 4. Autosave stays Phase 6: appearance saves with Ctrl+S like text.

## Needs your eyes

1. Look at all 14 on a real page of yours, in Paper and Ink, and at a small window. Tell me which aesthetics feel wrong; the page rendering is where taste matters.
2. The in-body heading sizes are a fixed ratio of the title size (0.8, 0.64 and 0.5). Batch 3 will make the hierarchy adjustable.
