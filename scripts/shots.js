// npm run shots: README screenshots from demo data (demo/data.js) into docs/
// Each shot: page id, optional @file name, wait in ms, optional button to click first.
const { spawn } = require('child_process');
const path = require('path');
const electron = require('electron');

// ждём кнопку до 5 с: страница может ещё грузить данные
const click = (text) => `(async () => { for (let i = 0; i < 50; i++) {
  const b = [...document.querySelectorAll('.view:not([hidden]) button')].find((x) => x.textContent.includes(${JSON.stringify(text)}));
  if (b) return b.click(); await new Promise((r) => setTimeout(r, 100)); } })()`;
const shots = [
  ['overview', 1500],
  ['diag', 2500, 'Начать проверку'],
  ['incidents', 1500],
  ['space', 2000, 'AppData'],
  ['programs', 1200],
  ['clean', 1800, 'Анализировать'],
  ['incidents@timeline', 1800, 'Что было до'], // модальное окно остаётся открытым, поэтому последним
];
const spec = shots.map(([id, ms, btn]) => [id, ms, btn ? encodeURIComponent(click(btn)) : ''].join(':')).join(',');
const root = path.join(__dirname, '..');

spawn(electron, ['.'], {
  cwd: root, stdio: 'inherit',
  env: { ...process.env, PCDOC_DEMO: '1', PCDOC_SHOTS: spec, PCDOC_SHOT_DIR: path.join(root, 'docs') },
}).on('exit', (code) => process.exit(code ?? 0));
