---
name: add-scan
description: Add a new check or data source to PC Doctor end to end - a PowerShell script or a new field in an existing one, its rendering in a section, a finding on the summary, demo data and checks. Use when asked to detect, show or diagnose something new (a log, a device, a setting, a kind of crash), or to extend what a section shows.
---

# Add a scan

Data flows one way: `ps/<name>.ps1` -> JSON result -> `src/renderer/js/pages/<section>.js`.
`demo/data.js` mirrors every result. Change all three together.

## Steps

1. Decide where it goes. Prefer a new field in an existing script over a new script: each
   script is a separate PowerShell start (~1 s). A slow source (> 2 s) gets its own
   `Emit-Progress` step so the progress bar moves.

2. Script (`ps/`):
   - dot-source `common.ps1`; use `Emit-Progress`, `Emit-Log`, `Emit-Result`, `Iso` for dates,
     `Short` for long messages;
   - ASCII only, English comments and strings (the UI translates);
   - read-only unless it is part of the cleanup; wrap each source in `try` so one failure does
     not lose the whole result, and return an empty list, not an error, when there is nothing;
   - anything that needs admin: check `$script:IsAdmin` and return a `note`/flag the UI can
     explain, instead of failing;
   - try it on this PC: `powershell -ExecutionPolicy Bypass -File ps\<name>.ps1`, check the
     timing and the `result` line. Never run `clean.ps1` or `program-action.ps1` for this.

3. UI (`src/renderer/js/pages/`): build with the helpers in `ui.js` (`card`, `table`, `badge`,
   `meter`, `empty`, ...); every string as `T('рус', 'eng')`
   from `i18n.js` (counts: `plural`, dates: `LOCALE`). Severity uses the status tones
   good / warning / serious / critical, always with an icon and a label. If it is worth
   attention, add a finding to the section summary (`issues()` in `diag.js`, `findings()` in
   `overview.js`) with a link to the tab that explains it. Explanations of codes and event IDs
   belong in `knowledge.js`.

4. Demo data: add the same field to the script's function in `demo/data.js`, with made-up but
   plausible values (no data from this PC).

5. Check:

   ```powershell
   npm run check
   npm run demo    # the section renders the demo data
   npm start       # the section renders this PC's data
   ```

6. Visible change: regenerate screenshots (the `screenshots` skill); new user-facing
   behavior: update README.md (Usage, How it works, Privacy if it adds network access).
