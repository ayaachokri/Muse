# Phase 3 · Batch 1 — notes data layer

Nothing in this batch is visible in the app yet. It is the foundation the editor (Batch 2) and the note list (Batch 3) stand on.

## Decisions you confirmed

- Phase boundaries stay as in the roadmap. Phase 3 saves explicitly (Ctrl+S) with a clear saved/unsaved status, saves safely when switching notes or leaving the editor, and never silently loses changes when the window closes.
- Timed autosave, crash recovery, backups, search and export stay in Phase 6.
- Formatting: headings, bold, italic, lists, links, checklists, code blocks. Tables are deferred.

## What this batch adds

| Area           | File                                                                      | What it does                                                                          |
| -------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Document rules | `src/shared/model/noteDoc.ts`                                             | What a saved note may contain; plain text, excerpt and word count derived from it     |
| Schemas        | `src/shared/model/notes.ts`                                               | Zod request/response schemas for notes                                                |
| Channels       | `src/shared/ipc/channels.ts`, `contract.ts`, `api.ts`                     | `notes:list`, `get`, `create`, `save`, `delete`, `setFavorite`                        |
| Errors         | `src/shared/ipc/result.ts`, `src/main/ipc/dispatch.ts`                    | `IpcException`: a handler can return NOT_FOUND or CONFLICT instead of a generic error |
| Database       | `src/main/db/notes.ts`                                                    | All note reads and writes, transactional                                              |
| Wiring         | `src/main/ipc/register.ts`, `src/preload/index.ts`                        | Handlers and the `window.muse.notes` bridge                                           |
| Tests          | `tests/unit/notes-doc.test.ts`, `notes-repo.test.ts`, `notes-ipc.test.ts` | 54 tests                                                                              |

No database migration is needed: the Phase 1 schema already has everything. No new npm packages.

## Behaviour worth knowing

- **Stale saves are refused, not applied.** Every note has a `revision`. A save must send the revision it loaded; if the stored one differs the save fails with CONFLICT and nothing changes.
- **Delete is soft.** `deleted_at` is set; the row stays in the database but disappears from every list and cannot be opened or saved. A Trash view and permanent purge belong to Phase 6.
- **Favorites** change neither `updated_at` nor `revision`, so favoriting can never cause a save conflict.
- **The search index is kept in step** (same transaction as each write) so Phase 6 starts with a correct index. There is no search feature yet. Index rows use the note's stable `seq` as their rowid.
- **Only editor-supported content is accepted**: paragraphs, headings 1–3, bullet / numbered / check lists, code blocks, line breaks; bold, italic and link marks. Links must be http, https or mailto. Later phases widen these lists.
- **Limits** (from DATA_MODEL §11): title 300 characters, single line; content 10 MB.
- **New notes** get a placeholder style (`muse.plain@1`) and the default page layout. Phase 4 decides what styles mean.

## Open items for you

1. `src/main/index.ts` and `src/main/window.ts` were not in the files you sent. Batch 3 needs them for the window-close protection.
2. Notebooks (collections) are not part of Batch 1; new notes have no notebook. Say if you want them in Phase 3.
3. ESLint was not run (its config was not in the files you sent).
