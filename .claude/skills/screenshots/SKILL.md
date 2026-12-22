---
name: screenshots
description: Regenerate the README screenshots of PC Doctor (docs/*.png) from demo data and review them. Use after a visible UI change, when adding a section or screenshot to the README, or when asked to update screenshots.
---

# Screenshots

README screenshots are rendered by the app itself from made-up data, never from a real scan:
a real scan shows the author's machine, user name, programs and games.

## Steps

1. Render:

   ```powershell
   npm run shots
   ```

   [scripts/shots.js](../../../scripts/shots.js) starts the app with `PCDOC_DEMO=1` and `PCDOC_LANG=en`
   (README screenshots are English; demo mode uses its own profile), opens each
   section from its `shots` list, clicks a button where needed (by its English label, for example
   **Start check**), waits, and saves `docs/<name>.png`. A modal shot goes last: the modal stays open.

2. Look at every changed image (read the PNG files). Check:
   - no real data: only `DESKTOP-DEMO`, `C:\Users\Alex`, the hardware and programs from
     [demo/data.js](../../../demo/data.js);
   - the page finished loading: no spinners, no progress bars, no toasts;
   - nothing is cut off where the README crops it;
   - no Russian text left in the English UI (a string without `T()`).

3. New section or state: add data to `demo/data.js` (same shape as the script's real result),
   add an entry to `shots` in `scripts/shots.js`, and reference the image in README.md with an
   `alt` text that says what it shows.

4. Commit the images in the same commit as the UI change (scope: the section, or `docs` if
   only screenshots change).
