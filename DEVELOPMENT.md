# Developing MUSE

See also `docs/ARCHITECTURE.md`, `docs/DATA_MODEL.md` and `docs/DESIGN_SYSTEM.md`.

## Layout
| Folder | Contents |
| --- | --- |
| `src/main` | Electron main process: database, files, backup, import, export, IPC |
| `src/preload` | The narrow `window.muse` bridge |
| `src/renderer` | React interface |
| `src/shared` | Zod schemas and types used by both sides |
| `tests`, `scripts` | Unit tests and end-to-end checks |
| `build` | Application icon |

## Security model
Context isolation and sandbox are on and Node integration is off. Only the main process touches
files and the database. Every IPC call checks its sender and validates input with Zod. Production
has a strict CSP, blocks navigation and popups, and packaged builds set Electron fuses.

## IPC
Channel names are in `src/shared/ipc/channels.ts`, handlers in `src/main/ipc/register.ts`.
To add one: define its schema in `src/shared`, register the handler, expose it in the preload.

## Database
SQLite in `%APPDATA%\MUSE`, WAL mode, `synchronous = FULL`. Migrations are in
`src/main/db/migrations`; add a new file, never edit a released one. Tables: `collections`,
`notes`, `tags`, `note_tags`, `themes`, `theme_favorites`, `assets`, `asset_refs`,
`note_revisions`, `settings`, plus the `notes_fts` search index.

A restore is staged, then applied at the next start (`src/main/backup/pending.ts`).
Errors are logged to `%APPDATA%\MUSE\logs\muse.log`.

`npm run dev` uses the same data folder as the installed app. Back up before experiments.

## Commands
```powershell
npm run dev
npm test              # unit tests
npm run typecheck
npm run lint
npm run smoke         # builds, then drives the real app with temporary data
npm run restore-e2e   # builds, then performs a real restore with temporary data
npm run dist          # Windows installer
```

## Packaging
Settings are in `electron-builder.yml`. The output is `dist\MUSE-Setup-<version>.exe`.
`better-sqlite3` ships prebuilt binaries, so it is not recompiled. Never change `appId` after a
release. To release, change the version in `package.json`, run the checks above, then `npm run dist`.
