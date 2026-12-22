<p align="center">
  <img src="build/icon.png" width="96" alt="">
</p>

<h1 align="center">PC Doctor</h1>

<p align="center">
  Windows diagnostics and cleanup: why the PC crashed or froze, what is broken, what takes up disk space.
</p>

<p align="center">
  <a href="https://github.com/vladimirbahmetyev/PC-Doctor/actions/workflows/tests.yml"><img src="https://github.com/vladimirbahmetyev/PC-Doctor/actions/workflows/tests.yml/badge.svg" alt="Tests"></a>
  <a href="https://github.com/vladimirbahmetyev/PC-Doctor/actions/workflows/release.yml"><img src="https://github.com/vladimirbahmetyev/PC-Doctor/actions/workflows/release.yml/badge.svg" alt="Release"></a>
  <a href="https://github.com/vladimirbahmetyev/PC-Doctor/releases/latest"><img src="https://img.shields.io/github/v/release/vladimirbahmetyev/PC-Doctor" alt="Latest release"></a>
</p>

<p align="center">
  <img src="docs/overview.png" width="800" alt="Overview: health score with findings, CPU, memory, GPU, disks and the stability chart">
</p>

## Download

| Platform | File | |
|---|---|---|
| Windows 10/11, x64 | [PC-Doctor-Setup.exe](https://github.com/vladimirbahmetyev/PC-Doctor/releases/latest/download/PC-Doctor-Setup.exe) | installer, updates itself |
| Windows 10/11, x64 | [PC-Doctor-Portable.exe](https://github.com/vladimirbahmetyev/PC-Doctor/releases/latest/download/PC-Doctor-Portable.exe) | single exe, no install, no updates |

All versions: [Releases](https://github.com/vladimirbahmetyev/PC-Doctor/releases).

## Install

Run the installer. Releases are not code-signed yet, so SmartScreen may warn:
**More info → Run anyway**.
The app asks for administrator rights at every start (UAC): reading crash dumps, SMART data
and the cleanup need them.

## Usage

The UI is in Russian. Sections, top to bottom in the sidebar:

| Section | What it shows or does |
|---|---|
| **Обзор** (Overview) | Health score 0–100 with findings, CPU, memory, GPU, uptime, free space, disk health, Windows reliability index for 30 days |
| **Диагностика** (Diagnostics) | Event log errors for 30 days, grouped and explained (real problems vs. routine Windows noise), problem devices, drivers, services, startup, scheduled tasks, PATH, updates. **Сохранить отчёт** saves a text report |
| **Сбои и зависания** (Crashes) | Unexpected shutdowns, blue screens and GPU driver hangs for 90 days, with the stop code explained. **Что было до** shows the event log before the crash; **WinDbg** analyzes the dump (offers to install WinDbg) |
| **Место на диске** (Disk space) | Folder sizes with drill-down for a drive, the user folder, AppData or any path; installed games (Steam, Epic, launcher folders) |
| **Программы** (Programs) | Search and uninstall; broken entries whose folder or uninstaller is gone, removable with a `.reg` backup |
| **Очистка** (Cleanup) | Analysis first, then pick the items: unused devices and drivers, dead scheduled tasks, stale antivirus entries, temp files, update cache, dumps, DISM and SFC |

Everything that changes the system asks for confirmation first. The cleanup creates a
restore point before it starts (on by default).

| Diagnostics | Crashes | Event log before a crash |
|---|---|---|
| <img src="docs/diag.png" width="270" alt="Diagnostics summary: findings sorted by severity"> | <img src="docs/incidents.png" width="270" alt="Crashes: 90-day timeline and incidents with explained stop codes"> | <img src="docs/timeline.png" width="270" alt="Events before a blue screen, with the last entry before the reboot"> |

| Disk space | Programs | Cleanup |
|---|---|---|
| <img src="docs/space.png" width="270" alt="AppData folder sizes"> | <img src="docs/programs.png" width="270" alt="Installed programs with broken entries highlighted"> | <img src="docs/clean.png" width="270" alt="Cleanup plan with selectable steps and the space it frees"> |

## How it works

- An [Electron](https://www.electronjs.org) app; the data comes from PowerShell scripts in
  [ps/](ps/) (Windows PowerShell 5.1, built into Windows). Each script prints JSON lines
  (progress, log, result); the UI only renders them.
- Read-only scripts (`overview`, `diag`, `incidents`, `space`, `programs`, `clean-scan`, ...)
  change nothing. Only `clean.ps1` and `program-action.ps1` change the system, and only with
  the items you confirmed.
- Stop codes and event log messages are explained from a built-in table
  ([knowledge.js](src/renderer/js/knowledge.js)), not an online service.
- Removed registry entries are exported to `%LOCALAPPDATA%\PC Doctor\backups` first; a
  removed program folder goes to the Recycle Bin.
- Updates: the installed app checks GitHub Releases at start and once a day, downloads a newer
  version in the background and installs it on exit, or at once with **Перезапустить и
  обновить**. Turn it off in **О программе** (click the version at the bottom of the sidebar).

## Privacy

PC Doctor collects no data and has no telemetry. Scan results stay on the PC
(`%AppData%\PC Doctor`). Network requests:

- the update check: `latest.yml` and, if there is a newer version, the installer from GitHub
  (turn off with **Обновлять автоматически**);
- only when you click **WinDbg**: `winget install Microsoft.WinDbg` if it is missing, and debug
  symbols from the Microsoft symbol server for the dump being analyzed.

## Development

```powershell
npm install
npm start        # the app on this PC (most of it works without admin rights)
npm run demo     # the app with made-up data, scans nothing
```

Build, checks, screenshots and releases: [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

[Electron](https://github.com/electron/electron), [electron-builder and
electron-updater](https://github.com/electron-userland/electron-builder) (MIT).
