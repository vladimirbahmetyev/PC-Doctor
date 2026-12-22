// npm run check: what CI runs (.github/workflows/tests.yml). Changes nothing, scans nothing.
// - JS: syntax of every file in src/, demo/, scripts/, .claude/
// - PowerShell: every .ps1 parses, and is ASCII or UTF-8 with BOM (PS 5.1 reads BOM-less files as ANSI)
// - demo: every script in ps/ has demo data and it returns a result
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const walk = (dir, ext) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p, ext) : p.endsWith(ext) ? [p] : [];
});
const rel = (p) => path.relative(root, p);
let failed = 0;
const fail = (msg) => { failed++; console.error(`FAIL ${msg}`); };

// JS
const js = ['src', 'demo', 'scripts', '.claude'].flatMap((d) => walk(path.join(root, d), '.js'));
for (const f of js) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { fail(`${rel(f)}\n${e.stderr}`); }
}
console.log(`js: ${js.length} files`);

// PowerShell
const ps = [...walk(path.join(root, 'ps'), '.ps1'), ...walk(path.join(root, 'build'), '.ps1')];
for (const f of ps) {
  const buf = fs.readFileSync(f);
  const bom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  if (!bom && buf.some((b) => b > 127)) fail(`${rel(f)}: non-ASCII without a UTF-8 BOM`);
}
const parse = `$bad = 0; foreach ($f in ($env:PCDOC_PS_FILES -split ';')) { $e = $null; [void][System.Management.Automation.Language.Parser]::ParseFile($f, [ref]$null, [ref]$e); foreach ($x in $e) { $bad++; Write-Output ("{0}:{1}: {2}" -f $f, $x.Extent.StartLineNumber, $x.Message) } }; exit $bad`;
const shell = process.platform === 'win32' ? 'powershell.exe' : 'pwsh';
try {
  execFileSync(shell, ['-NoProfile', '-NonInteractive', '-Command', parse], { stdio: 'pipe', env: { ...process.env, PCDOC_PS_FILES: ps.join(';') } });
} catch (e) { fail(`PowerShell parse errors:\n${e.stdout}${e.stderr}`); }
console.log(`ps1: ${ps.length} files`);

// demo data
const demo = require('../demo/data.js');
const scripts = fs.readdirSync(path.join(root, 'ps')).filter((f) => f.endsWith('.ps1') && f !== 'common.ps1');
(async () => {
  for (const s of scripts) {
    const args = s === 'timeline.ps1' ? ['-At', new Date().toISOString()] : s === 'space.ps1' ? ['-Path', 'C:\\'] : [];
    if (s === 'clean.ps1') continue; // reads a plan file; covered by npm run demo
    if (s === 'live.ps1') { // runs until cancelled: expect a sample, then stop it
      let sample = null;
      const r = demo.run(s, [], (m) => { if (m.t === 'sample') sample = m.data; }, 'check');
      demo.cancel('check'); await r;
      if (!sample?.cpu || !sample?.ram) fail('demo/data.js: no sample for live.ps1');
      continue;
    }
    const r = await demo.run(s, args, () => {});
    if (!r.ok || !r.data) fail(`demo/data.js: no result for ${s}`);
  }
  console.log(`demo: ${scripts.length - 1} scripts`); // all but clean.ps1
  if (failed) { console.error(`${failed} check(s) failed`); process.exit(1); }
  console.log('OK');
})();
