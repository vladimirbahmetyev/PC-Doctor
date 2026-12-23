import { T, LANG } from './i18n.js';
import { h, btn, toast, tip } from './ui.js';
import { icon } from './icons.js';
import { mountUpdates } from './update.js';
import overview from './pages/overview.js';
import diag from './pages/diag.js';
import incidents from './pages/incidents.js';
import space from './pages/space.js';
import programs from './pages/programs.js';
import clean from './pages/clean.js';

const pages = [overview, diag, incidents, space, programs, clean];
const ctx = { info: { admin: false }, go, store: { history: {} } };
const views = {};
let current = null;

async function init() {
  ctx.info = await window.api.info();
  ctx.store.history = (await window.api.histGet()) || {};
  ctx.saveHistory = (key, value) => { ctx.store.history[key] = value; window.api.histSet(ctx.store.history); };

  const nav = document.getElementById('nav');
  for (const p of pages) {
    nav.append(h('button', { class: 'nav-item', 'data-id': p.id, onclick: () => go(p.id) },
      icon(p.icon), h('span', null, p.title), h('span', { class: 'nav-dot', id: `dot-${p.id}` })));
  }
  const foot = document.getElementById('side-foot');
  foot.append(ctx.info.admin
    ? h('div', { class: 'admin-chip ok' }, icon('shield'), h('span', null, T('Администратор', 'Administrator')))
    : h('div', { class: 'admin-box' },
        h('div', { class: 'admin-chip' }, icon('admin'), h('span', null, T('Ограниченный режим', 'Limited mode'))),
        h('p', null, T('Чистка, дампы и SMART-данные дисков доступны с правами администратора.', 'Cleanup, crash dumps and disk SMART data need administrator rights.')),
        btn(T('Перезапустить от админа', 'Restart as admin'), relaunch, { kind: 'primary', iconName: 'shield', small: true })));
  mountUpdates(foot);
  window.api.onGo((page) => go(page)); // клик по уведомлению
  go('overview');
}

async function relaunch() {
  const ok = await window.api.relaunchAdmin();
  if (!ok) toast(T('Запуск от администратора отменён', 'Restart as administrator was cancelled'), 'warning');
}
ctx.relaunch = relaunch;

function go(id, opts) {
  const p = pages.find((x) => x.id === id);
  if (!p) return;
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.id === id));
  const main = document.getElementById('main');
  if (!views[id]) {
    views[id] = h('div', { class: 'view', 'data-id': id });
    main.append(views[id]);
    p.mount(views[id], ctx);
  }
  tip(null, null); // подсказка от прошлой страницы не должна висеть поверх новой
  const prev = pages.find((x) => x.id === current);
  if (prev && prev.id !== id && prev.hide) prev.hide();
  for (const [k, v] of Object.entries(views)) v.hidden = k !== id;
  views[id].classList.remove('enter'); void views[id].offsetWidth; views[id].classList.add('enter');
  main.scrollTop = 0;
  current = id;
  if (p.show) p.show(opts);
  document.getElementById('crumb').textContent = p.title;
  document.documentElement.lang = LANG;
}

// Page activity indicator in sidebar
// пока идёт хоть одно сканирование, фон переливается (body.busy); live.ps1 сюда не попадает
const busyJobs = new Map();
ctx.busy = (id, on) => {
  const d = document.getElementById(`dot-${id}`);
  const n = Math.max(0, (busyJobs.get(id) || 0) + (on ? 1 : -1));
  if (n) busyJobs.set(id, n); else busyJobs.delete(id);
  if (d) d.classList.toggle('on', busyJobs.has(id));
  document.body.classList.toggle('busy', busyJobs.size > 0);
  aurora(busyJobs.size > 0);
};

// три пятна плывут в случайные точки, пока что-то грузится; в покое таймер стоит
const auroraEl = document.body.appendChild(h('div', { id: 'aurora', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
let auroraTimer = null;
function drift() {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // случайные точки, но не ближе трети диагонали окна друг к другу (лучшая из 60 попыток)
  const W = innerWidth, H = innerHeight, min = 0.33 * Math.hypot(W, H);
  let best = null, bestGap = -1;
  for (let i = 0; i < 60 && bestGap < min; i++) {
    const pts = [...auroraEl.children].map(() => [0.1 + Math.random() * 0.8, 0.1 + Math.random() * 0.8]);
    let gap = Infinity;
    for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++)
      gap = Math.min(gap, Math.hypot((pts[a][0] - pts[b][0]) * W, (pts[a][1] - pts[b][1]) * H));
    if (gap > bestGap) { best = pts; bestGap = gap; }
  }
  [...auroraEl.children].forEach((b, i) => {
    const k = 0.7 + Math.random() * 0.6;
    b.style.transform = `translate(${best[i][0] * 100}vw, ${best[i][1] * 100}vh) scale(${k})`;
  });
  if (still) { clearInterval(auroraTimer); auroraTimer = null; }
}
function aurora(on) {
  if (on && !auroraTimer) {
    // каждый запуск начинается в новом месте: переставить без анимации, потом плыть
    for (const b of auroraEl.children) b.style.transition = 'none';
    drift();
    void auroraEl.offsetWidth;
    for (const b of auroraEl.children) b.style.transition = '';
    setTimeout(() => auroraTimer && drift(), 300);
    auroraTimer = setInterval(drift, 6500);
  }
  else if (!on && auroraTimer) { clearInterval(auroraTimer); auroraTimer = null; }
}
drift();

window.__go = go;
window.__ready = init();
