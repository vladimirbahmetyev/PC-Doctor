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
ctx.busy = (id, on) => { const d = document.getElementById(`dot-${id}`); if (d) d.classList.toggle('on', on); };

window.__go = go;
window.__ready = init();
