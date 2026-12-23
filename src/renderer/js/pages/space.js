import { T, plural, LOCALE } from '../i18n.js';
import { h, card, btn, badge, clear, loader, bytes, date, num, arr, progressBlock, meter, tabs, tip, esc, toast } from '../ui.js';
import { icon } from '../icons.js';
import { run } from '../run.js';

let root, ctx, vols = null, tab = 'space';
let scan = null;      // { root, drive, path }
let stack = [];       // drill-down path of nodes
let job = null, jobLabel = '';
let games = null, gamesJob = null;

export default {
  id: 'space', title: T('Место на диске', 'Disk space'), icon: 'disk',
  async mount(el, c) { root = el; ctx = c; render(); vols = await run(ctx, 'space', 'volumes.ps1').promise; render(); },
};

function header() {
  return h('div', { class: 'page-h' },
    h('div', null, h('h1', null, T('Место на диске', 'Disk space')), h('p', null, T('Что занимает место: папки, файлы и установленные игры.', 'What takes up space: folders, files and installed games.'))),
    h('div', { class: 'actions' }, tabs([{ id: 'space', label: T('Папки', 'Folders') }, { id: 'games', label: T('Игры', 'Games') }], (id) => { tab = id; render(); if (id === 'games' && !games && !gamesJob) loadGames(); }, tab)));
}

function render() {
  clear(root).append(header());
  if (tab === 'games') return renderGames();
  if (!vols) { root.append(loader()); return; }
  const cur = scan?.path;
  const pick = h('div', { class: 'drive-pick' },
    arr(vols.volumes).map((v) => h('button', { class: `drive-btn${cur === `${v.letter}:\\` ? ' active' : ''}`, onclick: () => startScan(`${v.letter}:\\`), disabled: !!job },
      h('div', { class: 'vol-letter' }, v.letter),
      h('div', null, h('div', { style: { fontWeight: 600 } }, `${v.label || T('Локальный диск', 'Local Disk')} (${v.letter}:)`), h('div', { class: 'small muted' }, T(`${bytes(v.free)} свободно из ${bytes(v.size)}`, `${bytes(v.free)} free of ${bytes(v.size)}`)),
        meter((v.size - v.free) / v.size, v.free / v.size < 0.1 ? 'critical' : v.free / v.size < 0.2 ? 'warning' : 'accent')))),
    h('button', { class: `drive-btn${cur === vols.profile ? ' active' : ''}`, onclick: () => startScan(vols.profile) }, h('div', { class: 'vol-letter' }, icon('folder')), h('div', null, h('div', { style: { fontWeight: 600 } }, T('Папка пользователя', 'User folder')), h('div', { class: 'small muted ellipsis', style: { maxWidth: '160px' } }, vols.profile))),
    h('button', { class: `drive-btn${cur === vols.appdata ? ' active' : ''}`, onclick: () => startScan(vols.appdata) }, h('div', { class: 'vol-letter' }, icon('layers')), h('div', null, h('div', { style: { fontWeight: 600 } }, 'AppData'), h('div', { class: 'small muted' }, T('Кэши и данные программ', 'App caches and data')))));
  const custom = h('input', { class: 'input', placeholder: T('Или введите путь к папке, например D:\\Games', 'Or type a folder path, for example D:\\Games'), style: { flex: 1 }, onkeydown: (e) => e.key === 'Enter' && custom.value.trim() && startScan(custom.value.trim()) });
  root.append(pick, h('div', { class: 'row', style: { margin: '12px 0 16px' } }, custom, btn(T('Сканировать', 'Scan'), () => custom.value.trim() && startScan(custom.value.trim()), { iconName: 'search' })));

  if (job) {
    const pb = progressBlock(); pb.set(jobLabel || T('Сканирую…', 'Scanning…'));
    root.append(pb.el, h('p', { class: 'small dim' }, T('Большие диски считаются 1–5 минут. Можно переключиться на другой раздел — сканирование продолжится.', 'Large drives take 1–5 minutes. You can switch to another section; the scan keeps running.')));
    job.pb = pb;
    return;
  }
  if (!scan) { root.append(card(null, {}, h('div', { class: 'empty' }, h('div', { class: 'empty-ic' }, icon('disk')), h('p', null, T('Выберите диск или папку — покажу, что занимает больше всего места. Кликайте по папкам, чтобы проваливаться глубже.', 'Pick a drive or folder to see what takes the most space. Click folders to drill down.'))))); return; }
  renderTree();
}

async function startScan(path, graftInto) {
  if (job) return;
  jobLabel = `${T('Сканирую', 'Scanning')} ${path}…`;
  job = run(ctx, 'space', 'space.ps1', ['-Path', path, '-Depth', '4', '-MinMB', '20'], (m) => { if (m.t === 'progress' && job?.pb) job.pb.set(`${T('Сканирую', 'Scanning')} ${path} — ${m.step}`, m.i, m.n); });
  render();
  const r = await job.promise;
  job = null;
  if (r) {
    if (graftInto) { graftInto.c = r.root.c; graftInto.deep = true; }
    else { scan = { root: r.root, drive: r.drive, path }; stack = [r.root]; }
    window.api.notify({ title: T('Место на диске подсчитано', 'Disk space scan finished'), body: `${path} — ${bytes(r.root.s)}`, page: 'space' });
    if (!r.isAdmin && /^[A-Z]:\\$/i.test(path)) toast(T('Без прав администратора часть системных папок не учитывается', 'Without administrator rights some system folders are not counted'), 'info');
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
      onmousemove: (e) => tip(e, `<b>${esc(k.n)}</b><div class="tt-sub">${esc(bytes(k.s))}${isDir && k.f >= 0 ? ` · ${num(k.f)} ${T('файлов', 'files')}` : ''}</div>`), onmouseleave: (e) => tip(e, null) },
      icon(isDir ? 'folder' : 'file'),
      h('div', { class: 'bar-name' }, k.n),
      h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: { width: `${(100 * k.s) / max}%` } })),
      h('div', { class: 'bar-size' }, bytes(k.s)),
      h('div', { class: 'bar-pct' }, `${node.s ? Math.round((100 * k.s) / node.s) : 0}%`),
      h('button', { class: 'icon-btn', title: T('Показать в проводнике', 'Show in Explorer'), onclick: (e) => { e.stopPropagation(); window.api.reveal(k.p); } }, icon('external')));
  });
  const d = scan.drive;
  root.append(card(null, {},
    h('div', { class: 'row', style: { marginBottom: '12px' } },
      stack.length > 1 && h('button', { class: 'icon-btn', title: T('Назад', 'Back'), onclick: () => { stack.pop(); render(); } }, icon('arrow-left')),
      crumbs, h('span', { class: 'spacer' }),
      h('span', { class: 'muted small' }, `${bytes(node.s)}${node.f > 0 ? ` · ${num(node.f)} ${T('файлов', 'files')}` : ''}`),
      btn(T('Открыть', 'Open'), () => window.api.openPath(node.p), { small: true, iconName: 'folder-open', kind: 'ghost' }),
      btn(T('Пересканировать', 'Rescan'), () => startScan(scan.path), { small: true, iconName: 'refresh', kind: 'ghost' })),
    d && stack.length === 1 && h('div', { class: 'small muted', style: { marginBottom: '10px' } }, T(`Учтено ${bytes(node.s)} из ${bytes(d.size - d.free)} занятых. Остальное — системные файлы без доступа, теневые копии и файлы подкачки.`, `Counted ${bytes(node.s)} of ${bytes(d.size - d.free)} used. The rest is system files without access, shadow copies and page files.`)),
    kids.length ? h('div', { class: 'bars' }, rows) : h('div', { class: 'table-empty' }, T('Внутри нет крупных элементов', 'Nothing large inside')),
    other > 50 * 2 ** 20 && h('div', { class: 'small dim', style: { padding: '8px 10px' } }, `+ ${T('мелкие файлы и папки', 'small files and folders')}: ${bytes(other)}`)));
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
  if (r) window.api.notify({ title: T('Поиск игр завершён', 'Game search finished'), body: T(`Найдено: ${games.length}`, `Found: ${games.length}`), page: 'space' });
  render();
}

function renderGames() {
  if (gamesJob || !games) { root.append(loader(T('Ищу игры Steam, Epic и в папках лаунчеров…', 'Looking for Steam, Epic and launcher games…'))); return; }
  if (!games.length) { root.append(card(null, {}, h('div', { class: 'empty' }, h('div', { class: 'empty-ic' }, icon('gamepad')), h('p', null, T('Игры не найдены', 'No games found'))))); return; }
  const total = games.reduce((a, g) => a + g.size, 0);
  const byDrive = {};
  for (const g of games) { const l = (g.path || '?').slice(0, 1).toUpperCase(); byDrive[l] = (byDrive[l] || 0) + g.size; }
  const max = games[0].size;
  const now = Date.now();
  root.append(
    h('div', { class: 'grid g-4', style: { marginBottom: '16px' } },
      h('section', { class: 'card stat' }, h('div', { class: 'stat-top' }, T('Всего игр', 'Games')), h('div', { class: 'stat-v' }, num(games.length))),
      h('section', { class: 'card stat' }, h('div', { class: 'stat-top' }, T('Занимают', 'Total size')), h('div', { class: 'stat-v' }, bytes(total))),
      ...Object.entries(byDrive).slice(0, 2).map(([l, v]) => h('section', { class: 'card stat' }, h('div', { class: 'stat-top' }, T(`На диске ${l}:`, `On ${l}:`)), h('div', { class: 'stat-v' }, bytes(v))))),
    card(T('Установленные игры', 'Installed games'), { iconName: 'gamepad', sub: T('Давно не запускавшиеся помечены — их можно удалить через лаунчер', 'Games not played for a long time are marked; remove them through their launcher'), actions: btn(T('Обновить', 'Refresh'), () => { games = null; loadGames(); }, { small: true, kind: 'ghost', iconName: 'refresh' }) },
      h('div', { class: 'bars' }, games.map((g) => {
        const days = g.lastPlayed ? (now - new Date(g.lastPlayed)) / 864e5 : null;
        const stale = g.exact && days != null && days > 120;
        return h('div', { class: 'bar-row dir', style: { gridTemplateColumns: '22px minmax(180px, 320px) 1fr 86px 150px 34px' }, onclick: () => window.api.openPath(g.path) },
          icon('gamepad'),
          h('div', { style: { minWidth: 0 } }, h('div', { class: 'bar-name', style: { fontWeight: 600 } }, g.name), h('div', { class: 'small dim ellipsis' }, `${g.launcher} · ${g.path}`)),
          h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: { width: `${(100 * g.size) / max}%` } })),
          h('div', { class: 'bar-size' }, bytes(g.size)),
          h('div', { class: 'small', style: { textAlign: 'right' } }, g.lastPlayed ? (stale ? badge(T(`не запускалась ${Math.round(days / 30)} мес`, `not played for ${Math.round(days / 30)} mo`), 'warning') : h('span', { class: 'muted' }, (g.exact ? T('играли ', 'played ') : T('изменена ', 'modified ')) + date(g.lastPlayed, false))) : h('span', { class: 'dim' }, '—')),
          h('button', { class: 'icon-btn', title: T('Показать в проводнике', 'Show in Explorer'), onclick: (e) => { e.stopPropagation(); window.api.reveal(g.path); } }, icon('external')));
      }))));
}
