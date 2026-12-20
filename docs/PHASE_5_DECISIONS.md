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

## 5b — object model and saving (done)

Code: `src/shared/model/objects.ts`, `notes:get` / `notes:save` in `src/main/db/notes.ts`. No migration: `notes.objects_json`, `assets` and `asset_refs` already existed.

- **A typed `style`, not a token map.** An object's look is a small fixed set of fields (fill, stroke, stroke width and style, named shadow, radius, text colour, bundled font, font size, alignment), each checked against a range or allow-list. This replaces the `TokenMap` sketched in `DATA_MODEL.md`, which would have let any catalog key through. No CSS is stored. Shadows are named (`soft`, `lifted`, `hard`), so each aesthetic draws them its own way.
- **Left out means follow the aesthetic.** A sticky note with no `style.fill` takes its aesthetic's sticky colour. This is how objects adapt to each theme without all looking the same.
- **Stacking order is the array order within each layer.** No numeric z-index to keep consistent.
- **Saving.** `objects` is optional on `notes:save`: left out means unchanged, present means "replace every object". Limits: 2000 objects, 5 MB of object data, 64 KB of text per object, unique ids. The same revision check as the page text applies, so a stale save changes nothing, objects included.
- **Reading is lenient.** A damaged object never stops a page opening: out-of-range numbers are pulled back into range, and an object that is still invalid, or repeats an id, is dropped. **Known limitation:** a dropped object is gone for good the next time the page is saved. Revisions and backups (Phase 6) are the real safety net.
- **Asset references** are rewritten inside the save transaction. An image whose file is missing from the asset store does **not** block the save (the object is kept and no reference is recorded), so a lost file can never cost someone their work. The editor will show a placeholder for it.
- Not in the model yet: image `crop`.

## 5c — importing pictures (done)

Code: `src/main/assets/{sniff,import}.ts`, `src/shared/model/assets.ts`, three `assets:*` channels (`importFromDialog`, `importBytes`, `getInfo`) behind `window.muse.assets`.

- **Main does the work, the page never names a file.** The picker is opened by main; dropped or pasted pictures arrive as bytes. A request carrying a path is rejected by validation.
- **What a file is comes from its bytes.** PNG, JPEG, GIF and WebP are recognised from their headers, which also give the size in pixels. The file name and any claimed type are ignored (a GIF called `.png` is stored as a GIF).
- **The original is kept untouched** (no recompressing, no downscaling). Files are stored as `assets/<first two hex>/<sha256>.<ext>`, written through a temporary file and renamed, so a crash cannot leave half a picture. The same picture imported twice is stored once and keeps its first name.
- **Limits:** 25 MB per file; at most 16 384 px on a side and 100 megapixels (a guard against decompression bombs); 20 files per picker selection. Picker files are checked on disk first, so an oversize file is refused without being read into memory.
- **A refusal is a normal answer, not an error.** Each file that is not imported comes back with its name (never its folder) and a plain reason, so one bad file never stops the others.
- **Missing files are visible.** `getInfo` reports `missing: true` when the library knows a picture but its file is gone, and importing it again restores the file.
- **Not done, on purpose:** SVG import (a text format that needs its own safety rules; bundled stickers are a separate path), thumbnails (images are shown directly; revisit in 5i if 200 images are slow), and removing pictures that no page uses (Phase 6).
- **Known limits:** only the header is read, so a file with a valid header and a damaged body is stored and shows as a broken picture. Pictures imported but never placed stay on disk until Phase 6 cleanup.
- **Not verified in the sandbox:** the native file picker itself. Its file-handling loop is unit-tested; the dialog call needs a check on your PC.

## 5d — objects in the editor (done)

Code: `src/renderer/src/features/objects/*` (`objectsState`, `useObjects`, `ObjectLayer`, `ObjectView`, `DeskTray`), wired into `NoteEditor.tsx`.

- **Two layers inside the sheet**, behind and in front of the text. The sheet is its own stacking context and everything the page is made of (title, rule, body) sits between the layers. Object positions are in the sheet's own pixels, measured from its top-left corner at 100% zoom.
- **Objects save with the page.** They count as unsaved changes and are sent with every save, like the page's style and layout. Selecting an object is not an edit. A click that does not move anything leaves the page saved.
- **Dragging only changes a CSS `translate`** on the dragged elements, with one state change on release, so the other objects are never touched: on a 200-object page, 40 drag moves changed 40 attributes on one element and inserted or removed nothing. Pressing an object never starts a text selection and never moves the caret.
- **Keyboard equivalents:** Tab reaches every object and selects it; arrows move 1 px, Shift+arrows 10 px; Ctrl+D duplicates; Delete removes; Esc deselects and returns to the text. While an object has the focus, typing does nothing to the text; clicking the text or pressing Esc returns the keyboard to it. After Delete the keyboard stays with the page (changed in 5h), so Ctrl+Z can bring the object back.
- **Locked objects** can be selected but not moved, and Delete does not remove them.
- **Zoom (50, 75, 100, 125, 150, 200%)** uses CSS `zoom` on the sheet, converted in one place (`screenToPageDelta`). Checked in real Electron at 50% and 200%: rects are in screen pixels, text editing and caret placement stay correct, and a drag moves the object by exactly the pointer distance divided by the zoom.
- **The Desk tray** hangs under the type tray: a luggage-tag handle, printed compartment labels (Paper, Shapes, Selection), the same raised keys. Closed, it shows the tag, a count and the zoom control. It adds sticky notes, text boxes and eight shapes, and shows Duplicate and Remove for the selection.
- **Look.** Objects take their colours, type, corner radius and shadow from the page's aesthetic (the sticky-note tokens already in the catalog), so a sticky note is lavender on a kawaii page, tan on dark academia and orange with a hard pink shadow on pixel retro. Selection is drawn as print-shop crop marks, not a generic box.
- **New objects** land in the middle of what is on screen, inside the page, and step aside rather than stack exactly on top of another. The page grows to cover its lowest object.

**Not in 5d, on purpose:** resizing and rotating by hand and multi-select (5e); the "above/below the text" switch, Arrange mode, lock buttons, snapping and alignment (5f); typing into sticky notes and text boxes, which for now show the placeholder text they start with, and the object inspector (5g); adding pictures and stickers, and undo/redo for objects (5h). Until 5h there is no undo for moving or deleting an object; leaving the page without saving discards the changes.

**Known limits:**

- Zoom is a view setting and is not saved; a page reopens at 100%. At 200% the page scrolls sideways inside its column. In a window narrower than the page, zoom shows the page at its full width, while 100% shrinks it to fit, so text may wrap differently between the two.
- Ctrl+Plus and Ctrl+Minus still zoom the whole window (Electron's default menu), which is separate from page zoom. That predates this phase.
- Shapes stretch when resized unevenly; proportion lock arrives with resizing.
- Pictures and stickers already stored render, but a bundled sticker shows only a placeholder until the sticker set exists.
- Checked in the sandbox only (Electron under xvfb, no GPU). Frame times on your PC have not been measured.

## 5e — resizing, turning and selecting several (done)

Code: `ObjectLayer.tsx` (gestures), `useMarquee.ts`, handle styles in `ObjectLayer.module.css`, group maths and cursor angles in `transform.ts`, `setBoxes` / `selectIds` / `transformSelected` in `objectsState.ts`.

- **Handles.** One selected, unlocked object shows eight resize handles and a rotate ring on a short stem. The four corners are invisible targets sitting on the crop marks; the four edges are small paper knobs. Handles and marks scale by 1/zoom, so they stay the same size on screen at any zoom (12 px at 50%, 100% and 200%). Resize cursors turn with the object. A locked object shows none.
- **Resize** uses the 5a maths. The pointer movement is converted into the object's own directions and the opposite edge or corner stays fixed on the page. Verified through the real handles on a note turned 90° at 50%, 100% and 200%: dragging "east" down the page widens it and the west edge does not move.
- **Proportions.** Locked by default for pictures, stickers and shapes (except tape and lines); free for sticky notes, text boxes, tape and lines. Shift flips the default for the drag, Alt resizes from the centre. With proportions locked, an edge handle scales both dimensions about the centre line.
- **Rotate.** The ring turns the object by the angle the pointer sweeps around its centre (measured in screen pixels, so zoom cannot affect it). Shift snaps to 15°. Rotations are always stored in [0, 360).
- **A small tag** next to the object shows the size or angle while you drag.
- **Esc during a drag** puts everything back exactly. Only the dragged elements are written to while the pointer moves; the data changes once, on release.
- **Several objects.** Alt-drag across the page selects every object the band touches (Shift+Alt adds to the selection). A plain drag stays what it always was, selecting text, which is why the marquee needs Alt. Ctrl+A (with an object focused) selects every object. Several selected objects share one dashed outline with corner marks, four corner handles and a rotate ring. A corner scales the whole group uniformly about the opposite corner; the ring turns it about the middle of the outline; arrows and dragging move it. Locked objects stay put and are left out of the outline.
- **Keyboard equivalents.** Ctrl+arrows resize (Right and Down grow, Left and Up shrink; Shift for 10 px). The comma and full stop keys turn by 1° (Shift: 15°). Both announce the result to screen readers ("Size 210 by 200", "Rotated to 15 degrees", "Group rotated"). With proportions locked, one keystroke changes both sides, so shrinking works.
- **A bug found and fixed on the way:** pressing the group's handle cleared the selection before the gesture could begin, because the page-click handler only knew about objects. It now also recognises the group outline, and a smoke check covers it.

**Not in 5e, on purpose:** snapping, alignment, distribution and layer order (5f); typing into notes and the inspector (5g); undo (5h).

**Known limits:**

- A group scales uniformly only. Stretching a group would shear members that are turned differently, so it is not offered.
- Keyboard resize of one object grows it from its top-left corner, in the object's own directions.
- The marquee selects objects it touches, in the layer above the text, and highlights them when you let go, not while you drag.
- **Alt-drag was verified with simulated modifier keys.** On Windows, Alt can reveal Electron's hidden menu bar; check on your PC that Alt-drag selects without the menu appearing.
- No undo yet for any of this (5h).

## 5f — layers, Arrange mode, locking, snapping and lining up (done)

Code: `objectsState.ts` (lock, layer, stacking order, align, distribute), `transform.ts` (`snapMove`, `alignBoxes`, `distributeBoxes`), `ObjectLayer.tsx` (snapping, guides, keys), `DeskTray.tsx`, and `NoteEditor.tsx` (Arrange mode).

- **Behind or in front of the text.** Each object has a layer. In ordinary writing mode only objects in front can be handled, and a click on text that happens to sit over an object behind it puts the caret in the text and does not select the object (checked with real clicks). The tray's Layer keys move the selection between the layers; it lands on top of its new layer.
- **Arrange mode** is an explicit switch in the Desk bar. While it is on the text and the title are read-only, the writing is dimmed to 65% (see 5i) and the page gets a dashed outline, so there is no doubt which mode you are in. Objects behind the text become reachable, a plain drag across the page makes the marquee (no Alt needed), and Ctrl+A selects both layers. **Esc lets go of the selection; a second Esc leaves the mode** and puts the caret back in the text. The Handle drawer opens by itself.
- **Stacking order** is the array order within a layer. Bring to front, forward, backward and to back work from the tray and from the keys `]`, `[`, Shift+`]`, Shift+`[`. A selected block moves together and keeps its order; moves stay within the layer, so something behind the text can never jump in front of it. A locked object can still be reordered.
- **Lock** (button or Ctrl+L). A locked object can be selected but not moved, resized, turned, removed, lined up or moved between layers, and it shows a small padlock. Unlock first.
- **Snapping** while dragging: the left, middle and right of what you are moving meet the page's left edge, middle and right edge and the top of the page, and the edges and middles of other objects (as turned). The pull is 6 screen pixels at every zoom. Thin guide lines in the aesthetic's accent colour show what lined up. **Hold Alt to turn it off for one drag**; the Snap switch turns it off altogether. Arrow-key nudges are never snapped.
- **Line up** (own drawer): six alignments against the outline of the selection, and even spacing across or down for three or more (the outer two stay put). Locked objects are left out.
- **The tray** has two switches in its bar (Snap, Arrange) and three shallow drawers: Add, Handle (selection, layer, order) and Line up. **This was redesigned after looking at it:** the first version put everything in one drawer, which came out four rows tall and would have taken a third of a laptop screen while sticky.

**Two older checks had to change, for honest reasons.** The 5d drag checks now hold Alt, because snapping is on by default and they are about exact distances. And the Phase 4 check that counted every `tab` on the page (expecting exactly 14 spines) is now scoped to the aesthetic picker, since the Desk drawers are tabs too.

**Not in 5f, on purpose:** snapping while resizing or rotating; typing into notes and the inspector (5g); undo (5h).

**Known limits:**

- Objects snap to every other object, including ones far away or behind the text. The bottom of the page is not a snap target (a page has no fixed height).
- Arrange mode is not remembered between visits.
- The dimmed writing in Arrange mode is deliberate. (Its contrast was measured in 5i and the dimming raised from 50% to 65%.)
- No undo yet (5h).

## 5g — writing in notes, and the objects inspector (done)

Code: `ObjectTextEditor.tsx`, `noteExtensions.ts`, `DocView.tsx`, `ObjectsPanel.tsx`, `palette.ts`, and `setTextOf` / `setStyleSelected` / `setOpacitySelected` / `sharedStyle` in `objectsState.ts`.

- **Starting and finishing.** Double-click a sticky note or text box, or press Enter on a selected one. Esc finishes and leaves the note selected and focused, so Enter starts again. Clicking elsewhere also finishes. Locked notes and shapes cannot be edited. Double-click is recognised by MUSE itself (a second press on the same note within 450 ms that is let go without moving): the browser's own `dblclick` cannot be used because the layer captures the pointer. A second press that moves is still a drag.
- **What a note can hold:** paragraphs, bold, italic, and bullet, numbered and check lists. It is a strict subset of the page's own editor schema (guarded by a test that feeds it headings, code, links and quotes and checks that none survive and everything stays valid). No headings, code or links, and no hidden empty line after a list, so the caret starts at the end of what was written.
- **Always current.** Every change is stored at once, so there is nothing to flush: Ctrl+S while writing saves exactly what is on screen. A change to a note's text makes the page unsaved like any other edit.
- **Keys and presses belong to the note while it is being written.** Backspace, arrows and `]` edit text; they do not delete, move or reorder the note. A press and drag inside selects text and never moves the note. The editor fills the whole note, so clicking blank space in it keeps writing.
- **Reading.** `DocView` draws a note's bold, italic and lists. It renders through React, so a note's words can never become markup (tested with script and image tags).
- **The inspector** is a third pane of the appearance dock (Aesthetic, Customize, **Objects**), opened by the Desk's **Look** key or the dock's tab. Controls: paper colour (eight MUSE paper colours or any colour), opacity, ink colour, font (the bundled fonts), size, alignment, border width, style and colour, corner radius, shadow. Each colour row has a hatched chip, **follow the aesthetic**, which removes the setting so the page's own character decides again, and the pane has "Back to the aesthetic's look" for everything at once. Several objects can be changed together; settings that differ show as mixed; text controls appear only when a note or text box is selected; locked objects are left alone and the pane says so.
- **Every setting is checked on its own** against the same rules a saved page is held to, so a control cannot put an object in a state that cannot be saved.
- **`object.sticky.shadow` stays read-only and belongs to the aesthetic.** It remains what "lifted" means on a sticky note, so each aesthetic keeps its own character; a person chooses none, soft, lifted or hard for an object. **Saved presets do not carry object looks:** presets describe a page's look, objects are the page's content.

**Bugs found and fixed on the way:**

- Double-click never fired, because pointer capture sent `dblclick` to the layer.
- My first fix started editing on the _second press_, which broke click-then-drag on the same note (caught by the earlier 5f snapping checks); it now acts on the second release without movement, with a permanent regression check.
- The editor's CSS used `.ProseMirror` inside a CSS module, which renamed it, so the editor did not fill the note and clicking blank space ended editing.
- The editor inserted a hidden trailing paragraph after a list.

**Not in 5g, on purpose:** picture fit and frame controls and stickers (5h); undo and redo for objects (5h).

**Known limits:**

- A note has its own undo while it is being written (Ctrl+Z), which ends when writing ends. Undo for moves, deletions and style changes comes in 5h.
- Check boxes in a note can only be ticked while editing it.
- Text longer than the note is cut off at its edge; resize the note.
- The font choice was verified with a simulated change event, because a native drop-down cannot be driven with synthetic mouse events; the "any colour" input was not exercised.

## 5h — pictures, stickers and undo (done)

Code: `usePictures.ts`, `stickers.tsx`, `objectsHistory.ts`, plus `newObject` / `setImageSelected` in `objectsState.ts`, undo and redo in `useObjects.ts`, the Pictures drawer in `DeskTray.tsx`, and picture controls in `ObjectsPanel.tsx`.

**Pictures**

- Three ways in: the **From file…** key in the Pictures drawer (main opens the picker), **dropping files** on the window, and **pasting an image**. Dropped and pasted files travel as bytes; what a file really is is decided in main from its contents (5c). The original file is kept untouched.
- A picture arrives at **its own proportions, no larger than 360 px on its long side, and never blown up**. A dropped picture lands where it was dropped; a picked or pasted one in the middle of what is on screen. Several at once step aside from each other. Up to 20 files at once.
- A file that is refused (not a picture, too large, over the pixel limit) is named in the Desk bar with its plain reason, and nothing is added.
- The inspector shows **Picture fit** (Fill, Whole, Stretch) and **Frame** (None, Polaroid, Outline, Rounded) for pictures, and **Flip** for stickers. Pictures show no paper or text controls.

**Stickers**

- Twelve original drawings: sun, moon, cloud, flower, leaf, heart, star, coffee, book, pencil, paper clip, envelope. They are painted with four colours the page supplies (paper, shape, accent, ink), so the same sun is gold on one aesthetic and chalky on another, and carry a white die-cut edge. A sticker that a newer version of MUSE added shows its name instead of failing.

**Undo and redo for objects**

- Separate from the page's text undo, as agreed. **Ctrl+Z / Ctrl+Y (and Ctrl+Shift+Z) act on the objects when the keyboard is on an object, on the page itself, in Arrange mode, or in the dock's buttons. They leave the native text undo alone when the keyboard is in the page's text, in a note being written, or in any field.** The Desk bar has its own Undo and Redo keys, labelled "object", and says "Undid the last change" for a moment.
- 100 steps. A quick run of the same kind of change (arrow-key nudges, typing in a note, dragging a slider, a repeated colour) folds into one step. A new change clears what could be redone. Undo and redo mark the page unsaved. The history starts clean each time a page is opened; it is not saved.
- **A design change found by testing:** after pressing Delete, the keyboard used to move to the page text, so Ctrl+Z undid text instead of bringing the object back. After Delete the keyboard now stays with the page. Esc still returns to the text. The Desk's Remove key no longer moves the keyboard either.

**Bugs and gaps found on the way:** the Delete/undo focus problem above; a defensive line in the history (clearing redo when folding a change) that no test covered, now covered; my own test expected a small picture to be enlarged.

**Not verified in the sandbox:** the native file picker, and a real Ctrl+V of an image copied from another program (paste is tested with a simulated paste event). Drag-and-drop of real files from disk is tested with real files.

**Known limits:**

- Undo covers the objects only. The page's text, title, width and aesthetic have their own history or none.
- Dropping a folder, or a type MUSE does not read (SVG, BMP), is refused with a reason. A picture whose file goes missing shows a placeholder.
- Pictures are shown at full size; thumbnails (and the 200-object stress test) are 5i.

## 5i — remembered view, performance, accessibility (done)

- **Zoom and Arrange mode are remembered for each page** (your choice: both). A page reopens at the zoom it was left at, and in Arrange mode if it was left in it. The view is kept in the app's settings as one small map of page id to `{zoom, arrange}`: validated strictly on write, read forgivingly, capped at 200 pages with the least recently viewed forgotten first, and a page back at 100% and not arranged is removed. **It is view state, not page state: it never makes a page unsaved and never changes its revision.** The saved view loads together with the page, so it opens already at its zoom with no flash at 100%.
- **A page reopened in Arrange mode** shows everything Arrange mode shows (outline, pressed key, read-only text) and says "Arrange mode is on · Esc to go back to writing" for nine seconds. Esc leaves it at once. This is the safeguard for the one real risk of remembering the mode: a page that opens with locked text.
- **A bug introduced in 5f, fixed here:** switching Arrange mode on marked the page "unsaved", because TipTap announces an update whenever editability changes unless told not to. MUSE now always tells it not to, and a test pins both behaviours.
- **Performance, measured** in this sandbox on a page of 200 mixed objects against a page of one. The sandbox has **no GPU, so only the comparison means anything**, and none of it has been measured on your PC. Opening the page, selecting, typing in the page text, adding a note and undoing cost the same on both pages (ratio 1.00); the JS heap was the same (14 MB); dragging one of 200 objects changes only that object. Two findings: a drag wrote about nine redundant DOM attributes per pointer move (283 changes for 30 moves on both pages), now only what changed (35); and **zooming costs about twice as much with 200 objects** because zoom restyles every object. Two standard layout-containment tricks made no measurable difference, so zoom was left alone.
- **Thumbnails were not built:** nothing measured needed them, and large photographs were not stress-tested. `decoding="async"` was added to pictures as a safe measure, with no measured benefit claimed.
- **The Arrange dimming was measured and corrected.** Across all 14 aesthetics, 50% dimming fell below 3:1 contrast on ten of them (lowest 2.3:1, on kawaii). At 65% every aesthetic is 3.2:1 or better. It is now 65%.
- **Accessibility pass.** An axe-core sweep of eleven Phase 5 states (all object kinds, every Desk drawer, an object with handles, a group outline, a locked object, the Objects pane, a note being written, Arrange mode, in Paper and Ink) found nothing new. Only the older findings remain (toolbar "Heading 1" names, the 14 spine names, no level-one heading), which belong to the Phase 7 pass.

**Known limits:** zoom is the one operation that grows with the number of objects; pictures are not thumbnailed; all timings are sandbox timings.

## Planned limits and open points

- **Multi-select (proposal, to confirm in 5e):** move, rotate about the group's centre, and uniform scale. No non-uniform group scaling when members have different rotations, because it would shear them.
- **Undo:** objects get their own undo stack, routed by focus (editor focused → text undo; object selected or Arrange mode → object undo), as in ARCHITECTURE risk R3. The Undo button will say which one it acts on.
- **Objects count as unsaved changes** and save with the page (Ctrl+S, leaving, close prompt), through the existing revision check.
- **Open question for 5b:** what happens to objects when the page's width changes (560–1000 px). Default if you say nothing: objects keep their positions and are never moved by a width change; the page shows any that now lie outside it.

## Proposed order of work

| Step | Scope                                                                                                                   |
| ---- | ----------------------------------------------------------------------------------------------------------------------- |
| 5a   | Transform maths and this record (done)                                                                                  |
| 5b   | Object model, Zod schemas, `objects` in `notes:get` / `notes:save`, `asset_refs` in the save transaction. No UI. (done) |
| 5c   | Asset import (`assets:*` channels, hash, type sniffing, size limit, files in `userData/assets`) (done)                  |
| 5d   | Object layer in the editor, zoom control, selecting and moving (done)                                                   |
| 5e   | Resize, rotate, multi-select, marquee (done)                                                                            |
| 5f   | Layering (above/below text), Arrange mode, lock, align, snapping, keyboard equivalents (done)                           |
| 5g   | Sticky and text-box editing, object inspector in the appearance dock, `object.sticky.shadow` decision (done)            |
| 5h   | Image and sticker insertion, starter sticker set, object undo/redo (done)                                               |
| 5i   | Persistence checks, 200-object performance, accessibility, smoke checks, Phase 5 report (done)                          |
