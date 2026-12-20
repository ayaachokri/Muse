# MUSE — Phase 5 report

Phase 5: **movable, resizable, layered pictures, stickers, sticky notes, text boxes and shapes** on a page. Built in nine delivered steps, 5a to 5i, each as an overlay on the one before. **Awaiting your approval before Phase 6.**

## What was built

| Step | Delivered                                                                                                                                   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 5a   | The move, resize and rotate maths (rotate-then-resize, zoom), with the decision to build a custom controller instead of adding a dependency |
| 5b   | The object model, strict validation, saving objects with the page, `asset_refs` kept in the save transaction                                |
| 5c   | Picture import: type detected from the bytes, hashed, stored untouched, size and pixel limits                                               |
| 5d   | The object layer in the editor, the Desk tray, zoom 50 to 200%, selecting and moving                                                        |
| 5e   | Resize, rotate, proportion lock, group transforms, marquee selection, keyboard equivalents                                                  |
| 5f   | Behind or in front of the text, Arrange mode, lock, stacking order, snapping with guides, align and distribute                              |
| 5g   | Writing inside notes (bold, italic, lists), the objects inspector in the appearance dock                                                    |
| 5h   | Pictures by picker, drop and paste; twelve starter stickers; undo and redo for objects                                                      |
| 5i   | Zoom and Arrange mode remembered per page, performance measurement, contrast correction, accessibility pass                                 |

Against your brief: visual objects (stickers, images, sticky notes, text boxes, shapes), drag, resize, rotate, layer, duplicate, delete, undo; sticky notes with text, colours, size, font and rotation; image import with originals kept outside SQLite and only references in the database; per-object colours, opacity, borders, shadows, rotation and layering; and persistence through saving, navigating, closing and restarting. Every drag action has a keyboard equivalent. Objects take their look from the page's aesthetic.

## Files

**New (42):**

- `docs/PHASE_5_DECISIONS.md`
- `src/main/assets/import.ts`
- `src/main/assets/sniff.ts`
- `src/renderer/src/features/editor/usePersistedView.ts`
- `src/renderer/src/features/objects/DeskTray.module.css`
- `src/renderer/src/features/objects/DeskTray.tsx`
- `src/renderer/src/features/objects/DocView.tsx`
- `src/renderer/src/features/objects/ObjectLayer.module.css`
- `src/renderer/src/features/objects/ObjectLayer.tsx`
- `src/renderer/src/features/objects/ObjectTextEditor.tsx`
- `src/renderer/src/features/objects/ObjectView.module.css`
- `src/renderer/src/features/objects/ObjectView.tsx`
- `src/renderer/src/features/objects/ObjectsPanel.module.css`
- `src/renderer/src/features/objects/ObjectsPanel.tsx`
- `src/renderer/src/features/objects/docText.ts`
- `src/renderer/src/features/objects/noteExtensions.ts`
- `src/renderer/src/features/objects/objectsHistory.ts`
- `src/renderer/src/features/objects/objectsState.ts`
- `src/renderer/src/features/objects/palette.ts`
- `src/renderer/src/features/objects/stickers.tsx`
- `src/renderer/src/features/objects/transform.ts`
- `src/renderer/src/features/objects/useMarquee.ts`
- `src/renderer/src/features/objects/useObjects.ts`
- `src/renderer/src/features/objects/usePictures.ts`
- `src/shared/model/assets.ts`
- `src/shared/model/objects.ts`
- `src/shared/model/viewState.ts`
- `tests/unit/assets-import.test.ts`
- `tests/unit/assets-ipc.test.ts`
- `tests/unit/assets-sniff.test.ts`
- `tests/unit/doc-view.test.ts`
- `tests/unit/editable-not-an-edit.test.ts`
- `tests/unit/helpers-images.ts`
- `tests/unit/notes-objects.test.ts`
- `tests/unit/object-text.test.ts`
- `tests/unit/object-transform.test.ts`
- `tests/unit/objects-history.test.ts`
- `tests/unit/objects-model.test.ts`
- `tests/unit/objects-state.test.ts`
- `tests/unit/stickers.test.ts`
- `tests/unit/use-objects.test.ts`
- `tests/unit/view-state.test.ts`

**Modified (21):**

- `docs/DATA_MODEL.md`
- `docs/PHASES.md`
- `scripts/smoke.mjs`
- `src/main/db/notes.ts`
- `src/main/index.ts`
- `src/main/ipc/register.ts`
- `src/preload/index.ts`
- `src/renderer/src/features/editor/DockTabs.tsx`
- `src/renderer/src/features/editor/EditorPage.tsx`
- `src/renderer/src/features/editor/NoteEditor.module.css`
- `src/renderer/src/features/editor/NoteEditor.tsx`
- `src/renderer/src/features/editor/ThemedPage.module.css`
- `src/renderer/src/features/editor/useAppearance.ts`
- `src/shared/ipc/api.ts`
- `src/shared/ipc/channels.ts`
- `src/shared/ipc/contract.ts`
- `src/shared/model/noteStyle.ts`
- `src/shared/model/notes.ts`
- `src/shared/model/settings.ts`
- `tests/unit/notes-ipc.test.ts`
- `tsconfig.node.json`

## Verification (all run in the sandbox replica, none yet on your PC)

| After step       | Unit tests | Smoke checks (real Electron)                 |
| ---------------- | ---------- | -------------------------------------------- |
| Phase 4 baseline | 651        | 93                                           |
| 5a               | 677        | not re-run (no app code changed)             |
| 5b               | 748        | 97                                           |
| 5c               | 817        | 102                                          |
| 5d               | 845        | 126                                          |
| 5e               | 875        | 164                                          |
| 5f               | 900        | 206                                          |
| 5g               | 919        | 245                                          |
| 5h               | 945        | 286                                          |
| 5i               | **957**    | not re-run on the delivered tree (see below) |

**5i caveat:** the 5i checks in real Electron (remembered view 18 of 18 including a full quit and restart, the 200-object measurements, the contrast measurement, the 11-state accessibility sweep, and a 23-check keyboard-only walkthrough) were run in my sandbox _before it was reset_. The delivered 5i overlay re-applies the same code, with 957 unit tests passing, but the real-Electron smoke test has **not** been re-run on that rebuilt tree, and the new 5i smoke checks were lost with the reset and are not in this overlay. Run `npm run smoke` on your PC.

Typecheck and lint are clean. Prettier warns only on `scripts/ensure-electron.mjs`, which predates Phase 5. The new object logic was mutation-tested step by step (deliberately broken in dozens of ways); every surviving mutant was either killed by a new test or shown to be unreachable. An axe-core sweep of every state Phase 5 added found nothing new.

## Bugs found by the checks and fixed

Double-click never firing (pointer capture); a double-click fix that broke click-then-drag; the Arrange switch marking pages unsaved; pressing a group's handle clearing the selection; Delete leaving the keyboard where Ctrl+Z undid the wrong thing; the note editor not filling its note; a hidden blank line after lists; the Phase 4 spine count colliding with the new tabs; snapping disagreeing with exact-distance tests; and Arrange dimming that failed contrast on ten aesthetics.

## Known limits and remaining issues

- **Never run on your PC:** the native file picker, a real Ctrl+V of an image from another program, Alt-drag on Windows (Alt may reveal Electron's hidden menu bar), and every performance number.
- Zoom costs about twice as much with 200 objects; pictures are drawn at full size (no thumbnails); nothing was stress-tested with very large photographs.
- No undo for the page's text beyond the editor's own, title, width or aesthetic; the object history is per visit and is not saved.
- Resizing and rotating do not snap; groups scale uniformly only; a note's text longer than the note is cut off.
- SVG, BMP and folders cannot be imported; they are refused with a reason.
- The older accessibility findings (toolbar names, 14 spine names, no level-one heading) are untouched and belong to the Phase 7 pass.
- `object.sticky.shadow` stays read-only and belongs to the aesthetic; saved presets do not carry object looks.

See `PHASE_5_DECISIONS.md` for every decision and its reasons.
