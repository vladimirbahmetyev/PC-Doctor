// Проверка релиза: опубликована ли текущая версия из origin/main в GitHub Releases.
// Последняя строка вывода — решение: OK (0), WAIT (10), MISSING (20); 1 — GitHub API недоступен.
//   node .claude/skills/release-check/check.js
const { execSync } = require('child_process');

const REPO = 'vladimirbahmetyev/PC-Doctor';
const NEED = ['PC-Doctor-Setup.exe', 'PC-Doctor-Portable.exe', 'latest.yml'];
const sh = (c) => execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const done = (word, code, why) => { if (why) console.log(why); console.log(word); process.exit(code); };

async function api(path) {
  const headers = { 'User-Agent': 'pc-doctor-release-check', Accept: 'application/vnd.github+json' };
  if (process.env.GH_TOKEN) headers.Authorization = `Bearer ${process.env.GH_TOKEN}`;
  const r = await fetch(`https://api.github.com/repos/${REPO}${path}`, { headers });
  if (r.status === 404) return null;
  if (!r.ok) done('ERROR', 1, `GitHub API ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

(async () => {
  sh('git fetch -q origin main');
  const version = JSON.parse(sh('git show origin/main:package.json')).version;
  const pushedAt = new Date(sh('git log -1 --format=%cI origin/main'));
  console.log(`origin/main: ${version}, last commit ${pushedAt.toISOString()}`);

  const rel = await api(`/releases/tags/v${version}`);
  if (rel) {
    const names = rel.assets.map((a) => a.name);
    const missing = NEED.filter((n) => !names.includes(n));
    console.log(`release v${version}: ${rel.draft ? 'draft' : 'published'} ${rel.published_at || ''}; assets: ${names.join(', ')}`);
    if (!rel.draft && !missing.length) done('OK', 0);
    if (rel.draft) console.log('release is a draft: the updater ignores drafts');
    if (missing.length) console.log(`missing assets: ${missing.join(', ')}`);
  } else {
    console.log(`release v${version}: none`);
  }

  const runs = (await api('/actions/workflows/release.yml/runs?branch=main&per_page=5'))?.workflow_runs || [];
  for (const r of runs) console.log(`run #${r.run_number} ${r.status}/${r.conclusion || '-'} ${r.created_at} ${r.head_sha.slice(0, 7)} ${r.html_url}`);
  const active = runs.find((r) => r.status !== 'completed');
  if (active) done('WAIT', 10, 'a Release run is in progress');
  if (Date.now() - pushedAt < 15 * 60e3 && !rel) done('WAIT', 10, 'the push is under 15 minutes old');
  done('MISSING', 20, 'the release of this version was not published');
})().catch((e) => done('ERROR', 1, String(e)));
