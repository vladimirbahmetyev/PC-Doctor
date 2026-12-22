# PC Doctor

Windows diagnostics and cleanup (Electron, PowerShell 5.1 scripts in `ps/`, plain JS UI).
Layout and the script protocol: [CONTRIBUTING.md](CONTRIBUTING.md#layout). Repository and
release setup mirror [Custom-windows-mixer](https://github.com/vladimirbahmetyev/Custom-windows-mixer),
except that builds go to GitHub Releases (the installer is ~120 MB, over GitHub's file limit).

## Safety

This app runs on the author's own PC with admin rights.

- Never run `clean.ps1`, `program-action.ps1` or `windbg.ps1 -Install` to test a change, and
  never click **Start cleanup** / **Uninstall** (**Начать очистку** / **Удалить**) in a running
  app, unless the user asks for that exact run. Test with `npm run demo` and the read-only scripts.
- Read-only scripts must stay read-only. Anything that changes the system goes through the UI
  with a confirmation, and backs up first where it can (`.reg` export, Recycle Bin, restore point).

## Commits

English only, subject and body.

**Subject:** `<scope>: <summary>`, at most 72 characters, no trailing period.

- `<scope>` is the version for a commit that bumps it (`0.2.0: ...`), otherwise the area:
  `overview`, `diag`, `incidents`, `space`, `programs`, `clean`, `ui`, `ps`, `updater`,
  `demo`, `build`, `release`, `ci`, `docs`, `skills`.
- `<summary>` is imperative and lowercase: `explain stop code 0x116`, not `Fixed ...` /
  `fixes ...`. Name the user-visible effect, not the file you touched.

**Body** (skip it for trivial changes): a blank line after the subject, wrapped at 72.

- Lead with why: the problem or symptom, then what changed. Not a file list; the diff shows that.
- Several changes: a `- ` bullet each.
- Back claims with numbers when you have them (`17 -> 4 broken entries`, `16 s scan`).
- Trailers (`Co-Authored-By: ...`) go last, after a blank line.

**Scope of a commit:** one logical change. A version bump ships in the same commit as the
change it releases; the version lives in `package.json` and `package-lock.json`
(`npm version X.Y.Z --no-git-tag-version`).

Example:

```
0.2.0: show what happened before a crash

The crash list said when the PC went down, but not why. Now each
incident opens the event log around the reboot.

- anchored on the boot after the crash, 180 min before and 3 after
- the last entry before the boot marks when the PC stopped responding

Co-Authored-By: ...
```

## README

- English; concise and factual, written for a user first and a contributor second.
  Order: what it is, Download, Install, Usage, How it works, Privacy, Development.
  Build, check, screenshot and release steps live in CONTRIBUTING.md, not in the README.
- No marketing words, no emoji, no restating the obvious. Prefer a short list or table to prose.
- Name buttons and sections by their English UI label in bold: **Start cleanup**.
- Download links point at `releases/latest/download/<file>`: keep the artifact names
  (`PC-Doctor-Setup.exe`, `PC-Doctor-Portable.exe`) stable in `package.json`.
- Screenshots in `docs/` come from `npm run shots` (demo data, never a real scan); regenerate
  them when the UI changes visibly.
- Update it in the same commit when behavior, commands, network access or requirements change.

## Language

- The app UI is Russian and English, picked from the Windows display language
  (`PCDOC_LANG=ru|en` overrides it). Every user-facing string is a pair `T('рус', 'eng')`
  from [i18n.js](src/renderer/js/i18n.js), in the page modules and `knowledge.js`; counts use
  `plural(n, [ru×3], [en×2])`, dates and numbers use `LOCALE`. Never add a string in one
  language only.
- Docs (README, CONTRIBUTING, skills) and commits are English.
- Code comments: Russian or English. Files in `ps/` stay ASCII-only, so comments and strings
  there are English (the UI translates what it shows).

## Files

- `ps/*.ps1` are ASCII-only. Other `.ps1` files (`build/make-icon.ps1`) are UTF-8 **with BOM**:
  Windows PowerShell 5.1 reads BOM-less files as ANSI and breaks Cyrillic. Don't rewrite files
  with `Get-Content | Set-Content` in PowerShell 5.1; use the edit tools or sed.
  `npm run check` enforces this.
- A script's result shape is a contract with its page and with `demo/data.js`: change all three
  together.
