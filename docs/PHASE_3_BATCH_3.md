# Phase 3 · Batch 3 — delete, favorites, and closing safely

Completes Phase 3. Needs Batches 1 and 2 applied first.

## What you can do

- **Delete a page** from the ledger (the delete mark on its row) or from the page itself (top right). A confirmation always appears; focus starts on **Keep page**. Deleting from the page works even with unsaved text: nothing tries to save a page that is gone.
- **Favorite a page** with its ribbon, in the ledger or at the top of the page. A favorite's ribbon stays visible; other rows show their actions on hover or keyboard focus.
- **Favorites** now lists your ribboned pages. Un-ribboning one there removes it from the list at once.
- **Close the window with unsaved changes** and MUSE holds the close and asks: **Save and close** (focused), **Keep editing**, or **Close without saving**. Escape means keep editing. If saving fails, the window stays open and says why.
- **If the page ever stops responding** while you close, MUSE waits four seconds and then asks natively ("Close without saving" / "Keep waiting"), so a stuck page can never trap you in an unclosable window.

## Files

| Area        | Files                                                                                                      |
| ----------- | ---------------------------------------------------------------------------------------------------------- |
| Close logic | `src/main/closeGuard.ts` (pure rules, unit-tested), `src/main/window.ts` (wiring)                          |
| IPC         | `channels.ts`, `contract.ts`, `api.ts`, `model/windowClose.ts`, `main/ipc/register.ts`, `preload/index.ts` |
| Page        | `features/editor/NoteEditor.tsx`, `useWindowCloseGuard.ts`, `sessionReducer.ts` (+ `.module.css`)          |
| Lists       | `features/notebooks/`: `NoteLedger`, `NoteList`, `useNoteList`, `ConfirmDelete`, `NotebooksPage`           |
| Favorites   | `features/favorites/FavoritesPage.tsx`                                                                     |
| Shared UI   | `design-system/primitives/IconButton`                                                                      |
| Tests       | `close-guard`, `window-close-ipc`, plus one more case in `session-reducer` (18 new tests)                  |

## Decisions worth knowing

- **Two channels and one event.** `window:setDirty` (page → main) and `window:closeResponse` (page → main) are normal validated channels. `window:closeRequested` is a push event main → page, kept in a separate `Events` list so it can never be invoked from the page. The preload only gives the page a `onCloseRequested(listener)` function; the event object is never exposed.
- **A page cannot close the window by itself.** Main ignores a "close" answer unless it asked first.
- **Closing asks; leaving a page saves.** Leaving a page inside MUSE saves it automatically (you asked for safe saving there). Closing the whole app prompts instead, because quitting with unsaved text is a bigger moment.
- **Delete is soft.** The row stays in the database but disappears from every list. The dialog tells you MUSE has no Trash yet.
- **Not covered:** a Windows shutdown while a page is unsaved, and a dev-mode reload (`Ctrl+R`) both lose unsaved text. Timed autosave and crash recovery (Phase 6) are the real fix.

## Needs your eyes

1. `npm run smoke` may fail on checks written for the old empty Notebooks/Favorites pages. If it does, send me `scripts/smoke.mjs` and the failing lines.
2. The Home page still says the writing tools are on their way. I left it alone; say when you want it updated.
3. Close the app with unsaved text on Windows and confirm the prompt appears over the title bar correctly. I verified the behaviour in Electron on Linux, not the Windows native title-bar overlay.
