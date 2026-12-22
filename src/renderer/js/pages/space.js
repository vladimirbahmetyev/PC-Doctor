import { h, card, btn, badge, clear, loader, bytes, date, num, arr, progressBlock, meter, tabs, tip, esc, toast } from '../ui.js';
import { icon } from '../icons.js';
import { run } from '../run.js';

let root, ctx, vols = null, tab = 'space';
let scan = null;      // { root, drive, path }
let stack = [];       // drill-down path of nodes
let job = null, jobLabel = '';
let games = null, gamesJob = null;

export default {
  id: 'space', title: 'Место на диске', icon: 'disk',
  async mount(el, c) { root = el; ctx = c; render(); vols = await run(ctx, 'space', 'volumes.ps1').promise; render(); },
};

function header() {
  return h('div', { class: 'page-h' },
    h('div', null, h('h1', null, 'Место на диске'), h('p', null, 'Что занимает место: папки, файлы и установленные игры.')),
    h('div', { class: 'actions' }, tabs([{ id: 'space', label: 'Папки' }, { id: 'games', label: 'Игры' }], (id) => { tab = id; render(); if (id === 'games' && !games && !gamesJob) loadGames(); }, tab)));
}

function render() {
  clear(root).append(header());
  if (tab === 'games') return renderGames();
  if (!vols) { root.append(loader()); return; }
  const cur = scan?.path;
  const pick = h('div', { class: 'drive-pick' },
    arr(vols.volumes).map((v) => h('button', { class: `drive-btn${cur === `${v.letter}:\\` ? ' active' : ''}`, onclick: () => startScan(`${v.letter}:\\`), disabled: !!job },
      h('div', { class: 'vol-letter' }, v.letter),
      h('div', null, h('div', { style: { fontWeight: 600 } }, `${v.label || 'Локальный диск'} (${v.letter}:)`), h('div', { class: 'small muted' }, `${bytes(v.free)} свободно из ${bytes(v.size)}`),
        meter((v.size - v.free) / v.size, v.free / v.size < 0.1 ? 'critical' : v.free / v.size < 0.2 ? 'warning' : 'accent')))),
    h('button', { class: `drive-btn${cur === vols.profile ? ' active' : ''}`, onclick: () => startScan(vols.profile) }, h('div', { class: 'vol-letter' }, icon('folder')), h('div', null, h('div', { style: { fontWeight: 600 } }, 'Папка пользователя'), h('div', { class: 'small muted ellipsis', style: { maxWidth: '160px' } }, vols.profile))),
    h('button', { class: `drive-btn${cur === vols.appdata ? ' active' : ''}`, onclick: () => startScan(vols.appdata) }, h('div', { class: 'vol-letter' }, icon('layers')), h('div', null, h('div', { style: { fontWeight: 600 } }, 'AppData'), h('div', { class: 'small muted' }, 'Кэши и данные программ'))));
  const custom = h('input', { class: 'input', placeholder: 'Или введите путь к папке, например D:\\Games', style: { flex: 1 }, onkeydown: (e) => e.key === 'Enter' && custom.value.trim() && startScan(custom.value.trim()) });
  root.append(pick, h('div', { class: 'row', style: { margin: '12px 0 16px' } }, custom, btn('Сканировать', () => custom.value.trim() && startScan(custom.value.trim()), { iconName: 'search' })));

  if (job) {
    const pb = progressBlock(); pb.set(jobLabel || 'Сканирую…');
    root.append(pb.el, h('p', { class: 'small dim' }, 'Большие диски считаются 1–5 минут. Можно переключиться на другой раздел — сканирование продолжится.'));
    job.pb = pb;
    return;
  }
  if (!scan) { root.append(card(null, {}, h('div', { class: 'empty' }, h('div', { class: 'empty-ic' }, icon('disk')), h('p', null, 'Выберите диск или папку — покажу, что занимает больше всего места. Кликайте по папкам, чтобы проваливаться глубже.')))); return; }
  renderTree();
}

async function startScan(path, graftInto) {
  if (job) return;
  jobLabel = `Сканирую ${path}…`;
  job = run(ctx, 'space', 'space.ps1', ['-Path', path, '-Depth', '4', '-MinMB', '20'], (m) => { if (m.t === 'progress' && job?.pb) job.pb.set(`Сканирую ${path} — ${m.step}`, m.i, m.n); });
  render();
  const r = await job.promise;
  job = null;
  if (r) {
    if (graftInto) { graftInto.c = r.root.c; graftInto.deep = true; }
    else { scan = { root: r.root, drive: r.drive, path }; stack = [r.root]; }
    if (!r.isAdmin && /^[A-Z]:\\$/i.test(path)) toast('Без прав администратора часть системных папок не учитывается', 'info');
  }
  render();
}

function renderTree() {
  const node = stack.at(-1);
  const kids = arr(node.c);
  const max = Math.max(1, ...kids.map((k) => k.s));
  const crumbs = h('div', { class: 'crumbs' }, stack.map((n, i) => [i > 0 && icon('chevron'), h('button', { onclick: () => { stack = stack.slice(0, i + 1); render(); } }, i === 0 ? n.n.replace(/\\$/, '') : n.n)]).flat());
  const other = node.s - kids.reduce((a, k) => a + k.s, 0);
  const rows = kids.map((k) => {
    const isDir = k.f !== -1;
    return h('div', { class: `bar-row${isDir ? ' dir' : ''}`, onclick: isDir ? () => enter(k) : null,
      onmousemove: (e) => tip(e, `<b>${esc(k.n)}</b><div class="tt-sub">${esc(bytes(k.s))}${isDir && k.f >= 0 ? ` · ${num(k.f)} файлов` : ''}</div>`), onmouseleave: (e) => tip(e, null) },
      icon(isDir ? 'folder' : 'file'),
      h('div', { class: 'bar-name' }, k.n),
      h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: { width: `${(100 * k.s) / max}%` } })),
      h('div', { class: 'bar-size' }, bytes(k.s)),
      h('div', { class: 'bar-pct' }, `${node.s ? Math.round((100 * k.s) / node.s) : 0}%`),
      h('button', { class: 'icon-btn', title: 'Показать в проводнике', onclick: (e) => { e.stopPropagation(); window.api.reveal(k.p); } }, icon('external')));
  });
  const d = scan.drive;
  root.append(card(null, {},
    h('div', { class: 'row', style: { marginBottom: '12px' } },
      stack.length > 1 && h('button', { class: 'icon-btn', title: 'Назад', onclick: () => { stack.pop(); render(); } }, icon('arrow-left')),
      crumbs, h('span', { class: 'spacer' }),
      h('span', { class: 'muted small' }, `${bytes(node.s)}${node.f > 0 ? ` · ${num(node.f)} файлов` : ''}`),
      btn('Открыть', () => window.api.openPath(node.p), { small: true, iconName: 'folder-open', kind: 'ghost' }),
      btn('Пересканировать', () => startScan(scan.path), { small: true, iconName: 'refresh', kind: 'ghost' })),
    d && stack.length === 1 && h('div', { class: 'small muted', style: { marginBottom: '10px' } }, `Учтено ${bytes(node.s)} из ${bytes(d.size - d.free)} занятых. Остальное — системные файлы без доступа, теневые копии и файлы подкачки.`),
    kids.length ? h('div', { class: 'bars' }, rows) : h('div', { class: 'table-empty' }, 'Внутри нет крупных элементов'),
    other > 50 * 2 ** 20 && h('div', { class: 'small dim', style: { padding: '8px 10px' } }, `+ мелкие файлы и папки: ${bytes(other)}`)));
}

function enter(k) {
  stack.push(k);
  if (!arr(k.c).length && !k.deep && k.s > 200 * 2 ** 20 && !job) { startScan(k.p, k); return; }
  render();
}

// ---------- games ----------
async function loadGames() {
  gamesJob = run(ctx, 'space', 'games.ps1');
  render();
  const r = await gamesJob.promise;
  gamesJob = null; games = r ? arr(r.games) : [];
  render();
}

function renderGames() {
  if (gamesJob || !games) { root.append(loader('Ищу игры Steam, Epic и в папках лаунчеров…')); return; }
  if (!games.length) { root.append(card(null, {}, h('div', { class: 'empty' }, h('div', { class: 'empty-ic' }, icon('gamepad')), h('p', null, 'Игры не найдены')))); return; }
  const total = games.reduce((a, g) => a + g.size, 0);
  const byDrive = {};
  for (const g of games) { const l = (g.path || '?').slice(0, 1).toUpperCase(); byDrive[l] = (byDrive[l] || 0) + g.size; }
  const max = games[0].size;
  const now = Date.now();
  root.append(
    h('div', { class: 'grid g-4', style: { marginBottom: '16px' } },
      h('section', { class: 'card stat' }, h('div', { class: 'stat-top' }, 'Всего игр'), h('div', { class: 'stat-v' }, num(games.length))),
      h('section', { class: 'card stat' }, h('div', { class: 'stat-top' }, 'Занимают'), h('div', { class: 'stat-v' }, bytes(total))),
      ...Object.entries(byDrive).slice(0, 2).map(([l, v]) => h('section', { class: 'card stat' }, h('div', { class: 'stat-top' }, `На диске ${l}:`), h('div', { class: 'stat-v' }, bytes(v))))),
    card('Установленные игры', { iconName: 'gamepad', sub: 'Давно не запускавшиеся помечены — их можно удалить через лаунчер', actions: btn('Обновить', () => { games = null; loadGames(); }, { small: true, kind: 'ghost', iconName: 'refresh' }) },
      h('div', { class: 'bars' }, games.map((g) => {
        const days = g.lastPlayed ? (now - new Date(g.lastPlayed)) / 864e5 : null;
        const stale = g.exact && days != null && days > 120;
        return h('div', { class: 'bar-row dir', style: { gridTemplateColumns: '22px minmax(180px, 320px) 1fr 86px 150px 34px' }, onclick: () => window.api.openPath(g.path) },
          icon('gamepad'),
          h('div', { style: { minWidth: 0 } }, h('div', { class: 'bar-name', style: { fontWeight: 600 } }, g.name), h('div', { class: 'small dim ellipsis' }, `${g.launcher} · ${g.path}`)),
          h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: { width: `${(100 * g.size) / max}%` } })),
          h('div', { class: 'bar-size' }, bytes(g.size)),
          h('div', { class: 'small', style: { textAlign: 'right' } }, g.lastPlayed ? (stale ? badge(`не запускалась ${Math.round(days / 30)} мес`, 'warning') : h('span', { class: 'muted' }, (g.exact ? 'играли ' : 'изменена ') + date(g.lastPlayed, false))) : h('span', { class: 'dim' }, '—')),
          h('button', { class: 'icon-btn', title: 'Показать в проводнике', onclick: (e) => { e.stopPropagation(); window.api.reveal(g.path); } }, icon('external')));
      }))));
}
