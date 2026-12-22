# Contributing

## Layout

| Path | What |
|---|---|
| [src/main.js](src/main.js) | Electron main process: runs `ps/*.ps1`, admin relaunch, reports, history |
| [src/updater.js](src/updater.js) | auto-update from GitHub Releases (electron-updater) |
| [src/preload.js](src/preload.js) | `window.api`, the only bridge between the UI and the main process |
| [src/renderer/](src/renderer/) | UI: plain ES modules and CSS, no bundler; one file per section in `js/pages/` |
| [src/renderer/js/knowledge.js](src/renderer/js/knowledge.js) | stop codes, event log hints, device classes (explanations in both languages) |
| [ps/](ps/) | the backend: one script per scan or action, shared helpers in `common.ps1` |
| [demo/data.js](demo/data.js) | made-up results for every script (`npm run demo`, screenshots, checks) |
| [build/](build/) | icon and its generator |
| [scripts/](scripts/) | `check`, `demo`, `shots` |

A script talks to the app through stdout, one JSON object per line:
`{"t":"progress","step":..,"i":..,"n":..}`, `{"t":"log","line":..,"level":..}`,
`{"t":"step","id":..,"state":..}` and finally `{"t":"result","data":{..}}`.
Any other line (DISM, sfc output) is shown in the log as text. Scripts run on their own too:
`powershell -ExecutionPolicy Bypass -File ps\overview.ps1`.

## Run

```powershell
npm install
npm start      # real scans of this PC
npm run demo   # demo/data.js instead of PowerShell
```

Most sections work without admin rights; the cleanup, dump headers, WinDbg and SMART data
need them (**Перезапустить от админа** in the sidebar). The cleanup and program removal change
this PC for real: test them in a VM, or with `npm run demo`.

## Check

```powershell
npm run check
```

Checks JS syntax, parses every `.ps1` with the PowerShell parser, checks `.ps1` encoding, and
runs every script's demo data. CI ([tests.yml](.github/workflows/tests.yml)) runs it on every
push. There are no UI tests: open the sections you touched, in `npm start` and `npm run demo`.

When a script's result changes shape, update [demo/data.js](demo/data.js) in the same commit.

## Build

```powershell
npm run dist   # dist\PC-Doctor-Setup.exe (NSIS) and dist\PC-Doctor-Portable.exe, not published
```

The exe asks for admin rights at start (`requestedExecutionLevel: requireAdministrator`).
`ps/` is unpacked next to `app.asar` so PowerShell can run the scripts.

## Screenshots

```powershell
npm run shots
```

Opens the app on demo data in English (`PCDOC_LANG=en`), clicks through the sections and writes `docs/*.png`
([scripts/shots.js](scripts/shots.js)). Regenerate them in the same commit as a visible UI
change. Never commit screenshots of real scans: they show the machine, user name and programs.

The icon is generated: `npm run icon` writes `build/icon.ico` and `build/icon.png`.

## Release

Bump `version` in [package.json](package.json) (and `package-lock.json`: `npm version X.Y.Z
--no-git-tag-version` does both) and push to `main`.
[release.yml](.github/workflows/release.yml) runs the checks, builds on `windows-latest` and
publishes release `vX.Y.Z` with `PC-Doctor-Setup.exe`, `PC-Doctor-Portable.exe` and
`latest.yml` (the update feed). It skips versions that already have a release; a newer version
cancels the build of an older one. Re-run via Actions → Release → Run workflow (**force**
deletes the release of the current version and rebuilds it).

Installed copies check `latest.yml` at start and once a day, download the update and install
it on exit. The portable exe and `npm start` never update.

Releases are not code-signed yet.

## Commits

See [CLAUDE.md](CLAUDE.md#commits).
