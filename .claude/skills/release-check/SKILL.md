---
name: release-check
description: Check whether GitHub Actions published the release for the current version of PC Doctor (release vX.Y.Z with PC-Doctor-Setup.exe, PC-Doctor-Portable.exe and latest.yml) and, if it did not, find out why and get it published. Use after pushing a version bump, when asked whether the release built or whether the update reached users, or when asked to "publish locally if GitHub didn't".
---

# Release check

A version bump pushed to `main` should produce a GitHub release `vX.Y.Z` with three assets.
Installed copies update only from a published (not draft) release that has `latest.yml`, so a
missing release or asset means users stay on the old version.

## Steps

1. Run the check from the repo root:

   ```bash
   node .claude/skills/release-check/check.js
   ```

   It fetches `origin/main`, reads the version from its `package.json`, looks up release
   `v<version>` and the last Release workflow runs. The last line is the decision:

   - `OK` (exit 0): published with all three assets. Report and stop.
   - `WAIT` (exit 10): a Release run is in progress, or the push is under 15 minutes old.
     Do not build. Tell the user; check again later if asked to keep watching.
   - `MISSING` (exit 20): continue with step 2.
   - exit 1: the GitHub API was unavailable (anonymous limit: 60 requests an hour; a
     `GH_TOKEN` in the environment raises it). Say so; do not act on a guess.

2. Find the cause from the run list it printed. Open the failed run's log if you can (with
   `gh run view <id> --log-failed` when `gh` is installed, otherwise give the user the link).
   Typical causes: `npm run check` failed (fix the code), `electron-builder` failed to download
   Electron (transient: re-run), the version was bumped in `package.json` but not in
   `package-lock.json` (`npm ci` fails), no run at all (the push touched no path in the
   workflow's `paths`).

3. Fix and re-run:
   - a code problem: fix it and push; if the version is unchanged, the next run still builds,
     because the release does not exist yet;
   - a transient failure: the user re-runs Actions -> Release -> Run workflow;
   - a broken release that exists (draft, missing assets): re-run with **force**, which deletes
     it and rebuilds.

4. Local publish, only if the user asks for it and CI cannot be used: it needs `GH_TOKEN` with
   `contents: write` on the repo and a clean tree at `origin/main` (`git status --short` empty,
   `git pull --rebase` succeeded; ask before stashing anything). Then:

   ```powershell
   npm ci
   npm run check
   npm run dist
   gh release create vX.Y.Z --target <origin/main sha> --title "PC Doctor X.Y.Z" `
     dist/PC-Doctor-Setup.exe dist/PC-Doctor-Setup.exe.blockmap dist/PC-Doctor-Portable.exe dist/latest.yml
   ```

   (the same steps as release.yml; do not use `electron-builder --publish always`: it uploads
   the two targets in parallel and the second one fails with 422)

   Never publish a version different from `package.json` on `origin/main`.

5. Verify: run the check again until `OK`, and confirm the download link from the README
   (`releases/latest/download/PC-Doctor-Setup.exe`) resolves to the new version.

6. Report: which version is published, what went wrong (if anything) and what was done.
