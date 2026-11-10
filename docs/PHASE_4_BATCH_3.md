# Phase 4 · Batch 3 — customizing a page

You can now change almost anything about how a page looks, live, and put any single thing back. This batch also adds "start a page from the gallery". Needs Batches 1 and 2 applied first.

## Start a page from the gallery

On **Aesthetics**, pick a spine and press **Start a page in …** (top right, beside the shelf title). A new page opens, title focused, already in that aesthetic, carrying any "Mix it" tweaks currently on screen. A heading size the gallery scaled past its limit is clamped, not lost.

## The Customize pane

Open the spines mark on a page; the dock now has two tabs: **Aesthetic** (choose, preview, apply) and **Customize**.

| Tab         | What you can change                                                                                                                                                                                                  |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**    | Heading font, size, weight, line height, letter spacing, italic; body font, size, weight, line height, letter spacing, space between paragraphs; the heading hierarchy (h1/h2/h3 as a share of the title); code font |
| **Colour**  | Text, muted text, headings, links, page, code background, selection, desk, accent, second accent, borders. Swatches from the page's own palette; **Borrow a palette** from any aesthetic as one explicit act         |
| **Page**    | Background pattern, frame, shadow, corner radius, side and top margins, **page width**                                                                                                                               |
| **Details** | Divider, bullet glyph, checkbox shape                                                                                                                                                                                |

- **Live, and honest.** Changes show on the page as you make them and count as _Unsaved changes_ until you save (Ctrl+S, leaving the page, or the close prompt). Nothing autosaves.
- **Per-property reset.** A property you changed has an ink dot and its own ↺ key that puts back only that value. **Reset all** asks first. Changing one colour never moves another; only **Borrow a palette** changes several, and it says so.
- **Contrast guidance, in words.** Each readable colour shows its ratio and what it means ("11.9:1 · readable on the page", "3.6:1 · large text only", "1.0:1 · hard to read"). It never blocks your choice.
- Link, selection and code-background colours follow your palette automatically (kept readable) until you set one by hand.

## How it stays safe

Every control is generated from the token catalog's spec, so it can only offer values the main process accepts. A property test walks **every slider position of every control, from minimum to maximum**, and checks the validator accepts it. No arbitrary CSS is ever stored.

## Data

- The catalog grew from 25 to **39 tokens** (+14), plus 3 **override-only** colours (link, selection, code background) that have no default because they are derived when unset. Every new default reproduces the Batch 2 page exactly, so no existing page changes until someone changes it. Your 103 theme tests pass unchanged.
- **Page width** is geometry, not style: stored in the page's existing `layout_json` (560–1000px), merged so other fields are kept, read leniently.
- `notes:create` accepts an optional validated `style` (used by the gallery button); `notes:save` accepts an optional `layout`.

## What changed

| Area    | Files                                                                                                                                                                                    |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Catalog | `shared/model/tokenCatalog.ts` (+14 tokens, override-only colours, `em` lengths), `noteStyle.ts`, **new** `noteLayout.ts`, `notes.ts`                                                    |
| Main    | `main/db/notes.ts`, `main/ipc/register.ts`                                                                                                                                               |
| Panel   | **new** `editor/CustomizePanel.tsx`, `TokenControl.tsx`, `DockTabs.tsx` (+css); `useAppearance.ts`, `AppearanceTray.tsx`, `NoteEditor.tsx`                                               |
| Page    | `ThemedPage.module.css` (new tokens), `NoteEditor.module.css`; **new** `themes/inspector.ts`; `themes/noteTheme.ts`                                                                      |
| Gallery | **new** `aesthetics/StartPage.tsx` (+css); `AestheticsPage.tsx` (button; the stale "preview only" caption is fixed)                                                                      |
| Config  | `vitest.config.ts` (`esbuild: { jsx: 'automatic' }`) and `tsconfig.node.json` (`"jsx": "react-jsx"`, two files listed): lets tests render React components. No existing test is affected |
| Smoke   | `scripts/smoke.mjs`: 4 checks added (gallery start, 3 customize)                                                                                                                         |
| Tests   | **new** `inspector`, `note-layout`, `token-control`; extended `note-style`, `note-theme`, `notes-repo`, `notes-ipc`, `use-appearance`, `themed-page-css` (119 new)                       |

## Bugs I caught by testing the real app

- Sliders had collapsed to their thumbs and selects were truncated: rows are now stacked.
- **Shadow and checkbox choices were saved but never drawn**: my edit to add their `data-*` attributes had silently not applied. Fixed, and a new test now fails if the stylesheet selects on any attribute the editor doesn't set (I proved it fails when the attribute is removed).

## Decisions and limits

- **Blockquotes, separators and highlights** are still not editor features (your default), so highlight colours have no control. The panel layout test lists every token without a control and why.
- **Page width is capped by the window**: 1000px asks for a wide page, but it can only be as wide as the window allows.
- **Font weight** on fonts that ship one weight is approximated by the browser (bold looks the same as regular on Press Start 2P).
- **No "revert to saved" yet**: before saving, use a property's ↺ or **Reset all**. After saving, a change is stored like text.
- **Not covered**: Arabic and right-to-left text (bundled fonts are Latin plus small CJK subsets).

## Needs your eyes

1. Try Customize on a page of yours: fonts, a colour or two, the width. Does anything feel clumsy or hard to find?
2. The dock is tall on a short window (its body scrolls). Tell me if it covers too much of the page for you.
3. Whether any of the 14 aesthetics needs a different default once you have tweaked them.
