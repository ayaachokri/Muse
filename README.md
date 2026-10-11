# MUSE

A highly customizable digital notebook for Windows. Electron · React · TypeScript · Vite · SQLite (TipTap arrives in Phase 4).

> **Status:** Phase 1 — desktop foundation (milestone M1.1). Not a note app yet: this milestone proves the secure
> Electron ↔ IPC ↔ SQLite pipeline. See `docs/` for the full blueprint and roadmap.

## Requirements

- Windows 10/11 (x64), Node.js ≥ 22.12 (developed on 24), npm, Git. **No C++ build tools needed.**

## Commands

| Command                                                       | What it does                                                                     |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `npm install`                                                 | Install dependencies (downloads the Electron binary once).                       |
| `npm run dev`                                                 | Start MUSE with hot reload.                                                      |
| `npm test`                                                    | Unit tests (Vitest): migrations, schema, search, IPC validation, security rules. |
| `npm run lint` / `npm run typecheck` / `npm run format:check` | Static checks.                                                                   |
| `npm run build`                                               | Production build into `out/`.                                                    |
| `npm run smoke`                                               | Build, launch the real app and verify security/IPC/DB via DevTools protocol.     |
| `npm run dist`                                                | Build the Windows installer into `dist/` (milestone M1.2).                       |

## Project layout

```
src/shared/    types, Zod IPC contract, security predicates, CSP — imported by every process
src/main/      Electron main: window, security, SQLite (db/), IPC (ipc/), muse-asset:// protocol
src/preload/   the single contextBridge → window.muse
src/renderer/  React UI (sandboxed; no Node, no fs)
tests/unit/    Vitest
scripts/       smoke.mjs (end-to-end check of the built app)
docs/          PRODUCT_SPEC · ARCHITECTURE · DATA_MODEL · ROADMAP · DESIGN_SYSTEM
```

Dependency rule (enforced by ESLint): `renderer → shared`, `main → shared`, `preload → shared`; never `renderer → main`.

## Where is my data?

`%APPDATA%\MUSE\` → `muse.db` (+ `-wal`/`-shm`), `assets\`, `backups\`.
