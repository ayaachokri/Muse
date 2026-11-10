# Phase 5 — decisions

Authoritative numbering is `PHASES.md`. The "Phase 8" object layer in `ROADMAP.md` is this phase.

## Scope (confirmed)

- All five object kinds: sticky note, sticker, image, text box, shape.
- A small **starter set** of original stickers (about 10–15 SVGs that take their colours from the page's aesthetic). The 60+ library with a licence registry stays in a later phase.
- **Zoom 50–200%** is built in this phase, so objects can be tested at 50, 100 and 200%.

## 5a — transform controller: custom, not `react-moveable`

**Decision:** a custom controller on Pointer Events with `setPointerCapture`. No new dependency.

|                                        | `react-moveable` 0.56                            | Custom (chosen)                                    |
| -------------------------------------- | ------------------------------------------------ | -------------------------------------------------- |
| Rotate-then-resize, snapping, groups   | Built in                                         | Written here, covered by pure tests                |
| Dependencies                           | 13 direct, about 4.6 MB unpacked                 | None                                               |
| Handle look and DOM                    | Its own markup and inline styles, to be restyled | Ours: handles can carry each aesthetic's character |
| Keyboard and screen-reader equivalents | Must be built on top either way                  | Built in from the start                            |
| Testability without a browser          | Poor                                             | The maths is pure and unit-tested                  |

**What was built:** `src/renderer/src/features/objects/transform.ts`, pure functions with no DOM or React.

- Boxes are stored unrotated (`x, y, w, h`) and turn about their centre by `rotation` degrees, clockwise like CSS `rotate()`.
- **Zoom is only a scale at the edge.** `screenToPageDelta` and `pointerToPage` convert once; every other function works in page space. Rotation angles are unchanged by uniform zoom.
- **Resize** converts the pointer movement into the object's own frame, so the "east" handle of a box turned 90° changes its width when the pointer moves down the page. The opposite edge or corner (or the centre, with Alt) stays exactly where it was on the page.
- Options: keep proportions (corner handles follow the larger change), grow from the centre, snap rotation to 15°.
- Sizes stop at 8 px and 8000 px (DATA_MODEL §11) instead of flipping through zero; positions are kept inside −2000…20000.
- Rounding to 0.01 px / 0.01° happens once, when a gesture ends (`roundForStorage`), not on every move.
- `rotatedBounds` and `pageHeightFor` give the page height needed so no object is cut off.

**Verified (in the sandbox replica, not on your PC):** 26 unit tests, including 600 seeded random cases across every handle, angle and zoom (50/100/200%) checking that the fixed edge never moves; 300 cases for proportion lock; a hand-computed 90° rotate-then-resize case.

**Not verified yet:** real pointer behaviour in Electron (caret and text selection staying untouched while dragging), 200-object drag smoothness, and anything involving the screen.

## Planned limits and open points

- **Multi-select (proposal, to confirm in 5e):** move, rotate about the group's centre, and uniform scale. No non-uniform group scaling when members have different rotations, because it would shear them.
- **Undo:** objects get their own undo stack, routed by focus (editor focused → text undo; object selected or Arrange mode → object undo), as in ARCHITECTURE risk R3. The Undo button will say which one it acts on.
- **Objects count as unsaved changes** and save with the page (Ctrl+S, leaving, close prompt), through the existing revision check.
- **Open question for 5b:** what happens to objects when the page's width changes (560–1000 px). Default if you say nothing: objects keep their positions and are never moved by a width change; the page shows any that now lie outside it.

## Proposed order of work

| Step | Scope                                                                                                            |
| ---- | ---------------------------------------------------------------------------------------------------------------- |
| 5a   | Transform maths and this record (done)                                                                           |
| 5b   | Object model, Zod schemas, `objects` in `notes:get` / `notes:save`, `asset_refs` in the save transaction. No UI. |
| 5c   | Asset import (`assets:*` channels, hash, type sniffing, size limit, files in `userData/assets`)                  |
| 5d   | Object layer in the editor, zoom control, selecting and moving                                                   |
| 5e   | Resize, rotate, multi-select, marquee                                                                            |
| 5f   | Layering (above/below text), Arrange mode, lock, align, snapping, keyboard equivalents                           |
| 5g   | Sticky and text-box editing, object inspector in the appearance dock, `object.sticky.shadow` decision            |
| 5h   | Image and sticker insertion, starter sticker set, object undo/redo                                               |
| 5i   | Persistence checks, 200-object performance, accessibility, smoke checks, Phase 5 report                          |
