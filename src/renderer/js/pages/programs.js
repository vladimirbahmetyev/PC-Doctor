import { h, card, btn, badge, table, clear, loader, bytes, date, num, arr, confirm, toast, checkbox, modal, logConsole } from '../ui.js';
import { icon } from '../icons.js';
import { run } from '../run.js';

let root, ctx, apps = null, isAdmin = false, filter = 'all', query = '', busyKey = null;

export default {
  id: 'programs', title: 'Программы', icon: 'box',
  mount(el, c) { root = el; ctx = c; load(); },
};

async function load() {
  clear(root).append(header(), loader('Читаю список установленных программ…'));
  const r = await run(ctx, 'programs', 'programs.ps1').promise;
  apps = r ? arr(r.apps) : []; isAdmin = r?.isAdmin;
  render();
}

function header() {
  return h('div', { class: 'page-h' },
    h('div', null, h('h1', null, 'Программы'), h('p', null, 'Удаление программ и «битых» записей, которые остались после неудачного удаления.')),
    h('div', { class: 'actions' }, btn('Параметры Windows', () => window.api.sys('apps'), { iconName: 'external', kind: 'ghost' }), btn('Обновить', load, { iconName: 'refresh' })));
}

const FILTERS = [
  { id: 'all', label: 'Все', fn: () => true },
  { id: 'orphan', label: 'Битые записи', fn: (a) => a.orphan },
  { id: 'recent', label: 'Установлены за 30 дней', fn: (a) => a.date && Date.now() - new Date(a.date) < 30 * 864e5 },
  { id: 'big', label: 'Больше 1 ГБ', fn: (a) => a.sizeKB > 1024 * 1024 },
];

function render() {
  clear(root).append(header());
  if (!apps) return;
  const orphans = apps.filter((a) => a.orphan);
  if (orphans.length) {
    root.append(h('div', { class: 'banner tone-warning' }, icon('alert'),
      h('div', null, h('div', { class: 'b-t' }, `Найдено битых записей: ${orphans.length}`), h('div', { class: 'b-d' }, 'Программа числится установленной, но её папки или деинсталлятора уже нет. Такие записи можно убрать (с резервной копией реестра).')),
      btn('Показать', () => { filter = 'orphan'; render(); }, { small: true })));
  }
  const list = h('div');
  const draw = () => {
    const f = FILTERS.find((x) => x.id === filter).fn;
    const q = query.toLowerCase();
    const rows = apps.filter(f).filter((a) => !q || `${a.name} ${a.publisher || ''}`.toLowerCase().includes(q));
    clear(list).append(table([
      { label: 'Программа', render: (a) => h('div', null, h('div', { style: { fontWeight: 600 } }, a.name, a.orphan && h('span', { style: { marginLeft: '8px' } }, badge(a.locMissing ? 'нет папки' : a.exeMissing ? 'нет деинсталлятора' : 'нет команды удаления', 'warning'))), h('div', { class: 'small dim' }, [a.publisher, a.version].filter(Boolean).join(' · '))) },
      { label: 'Установлена', render: (a) => (a.date ? date(a.date, false) : '—'), cls: 'nowrap' },
      { label: 'Размер', render: (a) => (a.sizeKB ? bytes(a.sizeKB * 1024) : '—'), cls: 'num' },
      { label: '', cls: 'act', render: (a) => h('div', { class: 'row', style: { justifyContent: 'flex-end' } },
        a.location && !a.locMissing && h('button', { class: 'icon-btn', title: 'Открыть папку', onclick: () => window.api.openPath(a.location) }, icon('folder-open')),
        a.orphan ? btn('Убрать запись', () => removeEntry(a), { small: true, kind: 'danger', iconName: 'trash', disabled: !!busyKey })
          : btn('Удалить', () => uninstall(a), { small: true, iconName: 'trash', disabled: !!busyKey || !a.uninstall })) },
    ], rows, { empty: 'Ничего не найдено' }));
    count.textContent = `${num(rows.length)} из ${num(apps.length)}`;
  };
  const count = h('span', { class: 'small dim' });
  const search = h('div', { class: 'search' }, icon('search'), h('input', { class: 'input', placeholder: 'Поиск по названию или издателю', value: query, oninput: (e) => { query = e.target.value; draw(); } }));
  const chips = h('div', { class: 'chips' }, FILTERS.map((f) => h('button', { class: `chip${filter === f.id ? ' active' : ''}`, onclick: (e) => { filter = f.id; chips.querySelectorAll('.chip').forEach((c) => c.classList.remove('active')); e.currentTarget.classList.add('active'); draw(); } }, f.label,
    f.id !== 'all' && h('span', { class: 'dim' }, num(apps.filter(f.fn).length)))));
  root.append(card(null, {}, h('div', { class: 'row wrap', style: { marginBottom: '14px' } }, search, chips, h('span', { class: 'spacer' }), count), list));
  draw();
}

async function uninstall(a) {
  const ok = await confirm(`Удалить «${a.name}»?`, h('div', null, h('p', null, 'Запустится деинсталлятор программы. Если он попросит подтвердить — соглашайтесь; передумали — просто закройте его окно.'), h('p', { class: 'mono small' }, a.uninstall)), { ok: 'Запустить деинсталлятор', danger: true });
  if (!ok) return;
  busyKey = a.key; render();
  toast(`Запущен деинсталлятор «${a.name}»…`, 'info');
  const r = await run(ctx, 'programs', 'program-action.ps1', ['-Action', 'uninstall', '-Key', a.key]).promise;
  busyKey = null;
  if (r?.ok && !r.stillInstalled) { toast(`«${a.name}» удалена`, 'good'); apps = apps.filter((x) => x.key !== a.key); }
  else if (r?.ok) toast(`«${a.name}» всё ещё в списке. Возможно, удаление отменено или требует перезагрузки.`, 'warning', 6000);
  render();
}

async function removeEntry(a) {
  if (a.scope === 'machine' && !isAdmin) {
    const go = await confirm('Нужны права администратора', 'Эта запись находится в общем разделе реестра. Перезапустить приложение от имени администратора?', { ok: 'Перезапустить' });
    if (go) ctx.relaunch();
    return;
  }
  let withFolder = !!(a.location && !a.locMissing);
  const ok = await confirm(`Убрать запись «${a.name}»?`, h('div', null,
    h('p', null, 'Запись будет удалена из списка установленных программ. Перед этим ветка реестра сохраняется в .reg-файл — его можно вернуть двойным кликом.'),
    a.location && !a.locMissing ? checkbox(withFolder, (v) => { withFolder = v; }, `Также переместить папку в Корзину: ${a.location}`) : h('p', { class: 'small dim' }, a.location ? `Папка ${a.location} уже отсутствует.` : '')), { ok: 'Убрать запись', danger: true });
  if (!ok) return;
  const args = ['-Action', 'remove-entry', '-Key', a.key]; if (withFolder) args.push('-Folder');
  const r = await run(ctx, 'programs', 'program-action.ps1', args).promise;
  if (r?.ok) { toast('Запись удалена. Резервная копия сохранена.', 'good'); apps = apps.filter((x) => x.key !== a.key); render(); }
  else if (r) toast(`Не удалось: ${r.error}`, 'critical');
}
