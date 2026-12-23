# MUSE

A desktop notebook for Windows where every page can have its own look. Everything is stored on
your computer: no account and no cloud.

![Home](docs/screenshots/home.png)

| Editor | Notebooks | Aesthetics |
| --- | --- | --- |
| ![Editor](docs/screenshots/editor.png) | ![Notebooks](docs/screenshots/notebooks.png) | ![Aesthetics](docs/screenshots/aesthetics.png) |

(Screenshots were captured from the Linux test build.)

## Features
- Rich-text editor with autosave
- 14 aesthetics, custom fonts, colours, page backgrounds and your own presets
- Sticky notes, text boxes, shapes and pictures you can move and resize
- Folders, tags, favourites, search, Trash and recovery copies
- Backup and restore, import (Markdown, text), export (PDF, web page, Markdown, text)

## Install
Run `MUSE-Setup-1.0.0.exe`. The installer is not code-signed, so Windows may say “Windows
protected your PC”: choose **More info**, then **Run anyway**. Only do this for a file you built
yourself or trust. A signed release needs a code-signing certificate.

Your notebook is in `%APPDATA%\MUSE` and is kept when you upgrade or uninstall.

## Development
Needs Node.js 24 (with npm 11).

```powershell
npm ci
npm run dev     # run the app
npm run dist    # build the installer into dist\
```

Built with Electron, React, TypeScript, electron-vite, TipTap, SQLite (better-sqlite3) and Zod.

- [User guide](USER_GUIDE.md)
- [Development guide](DEVELOPMENT.md): architecture, database, testing, packaging

## Known limitations
- Windows x64 only. No sync and no automatic updates.
- Pictures that are no longer used stay on disk.
- Very large photos have not been stress tested.
