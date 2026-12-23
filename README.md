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
  <img src="docs/overview.png" width="800" alt="Overview: current-state and 30-day stability scores with findings, CPU, memory, GPU, disks and the stability chart">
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

The UI is in English or Russian, following the Windows display language. Sections, top to
bottom in the sidebar:

| Section | What it shows or does |
|---|---|
| **Overview** | Two scores, 0–100: **Current state** (free space, disk health, protection, device errors; goes up as soon as you fix them) and **Stability, last 30 days** (blue screens and unexpected shutdowns, each counted for 30 days, plus the Windows reliability index). The **i** next to each verdict lists the deductions; CPU, memory and GPU load, GPU temperature, disk activity and temperature, refreshed every few seconds; free space, disk health, Windows reliability index chart |
| **Diagnostics** | Event log errors for 30 days, grouped and explained (real problems vs. routine Windows noise), problem devices, drivers, services, startup, scheduled tasks, PATH, updates. **Save report** saves a text report |
| **Crashes** | Unexpected shutdowns, blue screens and GPU driver hangs for 90 days, with the stop code explained. **What changed before the crashes** lists drivers, Windows updates and programs installed in the 7 days before the latest series of crashes began, on the same timeline as the crashes. **What happened before** shows the event log before the crash; **WinDbg** analyzes the dump (offers to install WinDbg); **I turned it off** marks a shutdown you caused (power button held, plug pulled) so it no longer counts in the score |
| **Disk space** | Folder sizes with drill-down for a drive, the user folder, AppData or any path; installed games (Steam, Epic, launcher folders) |
| **Programs** | Search and uninstall; broken entries whose folder or uninstaller is gone, removable with a `.reg` backup |
| **Cleanup** | Analysis first, then pick the items: unused devices and drivers, dead scheduled tasks, stale antivirus entries, temp files, update cache, dumps, DISM and SFC |

The window's close button hides PC Doctor to the tray, so a running check or cleanup is not
cut off by accident. Quit from the tray icon menu or **Exit** at the bottom of the sidebar;
starting it again brings back the open window.

When a check, scan or cleanup finishes while the window is hidden or in the background, a tray
notification says so; click it to open the result. Turn it off with **Notify when a check
finishes** in the tray icon menu.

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
  change nothing. `live` samples load and temperatures every ~3 s, only while **Overview** is
  open and the window is visible. Only `clean.ps1` and `program-action.ps1` change the system, and only with
  the items you confirmed.
- Temperatures: NVIDIA GPU through `nvidia-smi` (installed with the driver), disks through
  Windows storage counters (admin rights). Windows has no standard source for the CPU
  temperature; it appears when [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor)
  is running. Other GPUs show load only.
- Stop codes and event log messages are explained from a built-in table
  ([knowledge.js](src/renderer/js/knowledge.js)), not an online service.
- Removed registry entries are exported to `%LOCALAPPDATA%\PC Doctor\backups` first; a
  removed program folder goes to the Recycle Bin.
- Updates: the installed app checks GitHub Releases at start and once a day, downloads a newer
  version in the background and installs it on exit, or at once with **Restart and update**. Turn it off in **About** (click
  the version at the bottom of the sidebar).

## Privacy

PC Doctor collects no data and has no telemetry. Scan results stay on the PC
(`%AppData%\PC Doctor`). Network requests:

- the update check: `latest.yml` and, if there is a newer version, the installer from GitHub
  (turn off with **Update automatically** in **About**);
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
