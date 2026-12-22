import { T, plural, LOCALE } from '../i18n.js';
import { h, card, btn, badge, table, clear, loader, bytes, date, num, arr, confirm, toast, checkbox, modal, logConsole } from '../ui.js';
import { icon } from '../icons.js';
import { run } from '../run.js';

let root, ctx, apps = null, isAdmin = false, filter = 'all', query = '', busyKey = null;

export default {
  id: 'programs', title: T('Программы', 'Programs'), icon: 'box',
  mount(el, c) { root = el; ctx = c; load(); },
};

async function load() {
  clear(root).append(header(), loader(T('Читаю список установленных программ…', 'Reading installed programs…')));
  const r = await run(ctx, 'programs', 'programs.ps1').promise;
  apps = r ? arr(r.apps) : []; isAdmin = r?.isAdmin;
  render();
}

function header() {
  return h('div', { class: 'page-h' },
    h('div', null, h('h1', null, T('Программы', 'Programs')), h('p', null, T('Удаление программ и «битых» записей, которые остались после неудачного удаления.', 'Uninstall programs and remove broken entries left by a failed uninstall.'))),
    h('div', { class: 'actions' }, btn(T('Параметры Windows', 'Windows Settings'), () => window.api.sys('apps'), { iconName: 'external', kind: 'ghost' }), btn(T('Обновить', 'Refresh'), load, { iconName: 'refresh' })));
}

const FILTERS = [
  { id: 'all', label: T('Все', 'All'), fn: () => true },
  { id: 'orphan', label: T('Битые записи', 'Broken entries'), fn: (a) => a.orphan },
  { id: 'recent', label: T('Установлены за 30 дней', 'Installed in 30 days'), fn: (a) => a.date && Date.now() - new Date(a.date) < 30 * 864e5 },
  { id: 'big', label: T('Больше 1 ГБ', 'Over 1 GB'), fn: (a) => a.sizeKB > 1024 * 1024 },
];

function render() {
  clear(root).append(header());
  if (!apps) return;
  const orphans = apps.filter((a) => a.orphan);
  if (orphans.length) {
    root.append(h('div', { class: 'banner tone-warning' }, icon('alert'),
      h('div', null, h('div', { class: 'b-t' }, `${T('Найдено битых записей', 'Broken entries found')}: ${orphans.length}`), h('div', { class: 'b-d' }, T('Программа числится установленной, но её папки или деинсталлятора уже нет. Такие записи можно убрать (с резервной копией реестра).', 'The program is listed as installed, but its folder or uninstaller is gone. Such entries can be removed (with a registry backup).'))),
      btn(T('Показать', 'Show'), () => { filter = 'orphan'; render(); }, { small: true })));
  }
  const list = h('div');
  const draw = () => {
    const f = FILTERS.find((x) => x.id === filter).fn;
    const q = query.toLowerCase();
    const rows = apps.filter(f).filter((a) => !q || `${a.name} ${a.publisher || ''}`.toLowerCase().includes(q));
    clear(list).append(table([
      { label: T('Программа', 'Program'), render: (a) => h('div', null, h('div', { style: { fontWeight: 600 } }, a.name, a.orphan && h('span', { style: { marginLeft: '8px' } }, badge(a.locMissing ? T('нет папки', 'no folder') : a.exeMissing ? T('нет деинсталлятора', 'no uninstaller') : T('нет команды удаления', 'no uninstall command'), 'warning'))), h('div', { class: 'small dim' }, [a.publisher, a.version].filter(Boolean).join(' · '))) },
      { label: T('Установлена', 'Installed'), render: (a) => (a.date ? date(a.date, false) : '—'), cls: 'nowrap' },
      { label: T('Размер', 'Size'), render: (a) => (a.sizeKB ? bytes(a.sizeKB * 1024) : '—'), cls: 'num' },
      { label: '', cls: 'act', render: (a) => h('div', { class: 'row', style: { justifyContent: 'flex-end' } },
        a.location && !a.locMissing && h('button', { class: 'icon-btn', title: T('Открыть папку', 'Open folder'), onclick: () => window.api.openPath(a.location) }, icon('folder-open')),
        a.orphan ? btn(T('Убрать запись', 'Remove entry'), () => removeEntry(a), { small: true, kind: 'danger', iconName: 'trash', disabled: !!busyKey })
          : btn(T('Удалить', 'Uninstall'), () => uninstall(a), { small: true, iconName: 'trash', disabled: !!busyKey || !a.uninstall })) },
    ], rows, { empty: T('Ничего не найдено', 'Nothing found') }));
    count.textContent = `${num(rows.length)} ${T('из', 'of')} ${num(apps.length)}`;
  };
  const count = h('span', { class: 'small dim' });
  const search = h('div', { class: 'search' }, icon('search'), h('input', { class: 'input', placeholder: T('Поиск по названию или издателю', 'Search by name or publisher'), value: query, oninput: (e) => { query = e.target.value; draw(); } }));
  const chips = h('div', { class: 'chips' }, FILTERS.map((f) => h('button', { class: `chip${filter === f.id ? ' active' : ''}`, onclick: (e) => { filter = f.id; chips.querySelectorAll('.chip').forEach((c) => c.classList.remove('active')); e.currentTarget.classList.add('active'); draw(); } }, f.label,
    f.id !== 'all' && h('span', { class: 'dim' }, num(apps.filter(f.fn).length)))));
  root.append(card(null, {}, h('div', { class: 'row wrap', style: { marginBottom: '14px' } }, search, chips, h('span', { class: 'spacer' }), count), list));
  draw();
}

async function uninstall(a) {
  const ok = await confirm(T(`Удалить «${a.name}»?`, `Uninstall "${a.name}"?`), h('div', null, h('p', null, T('Запустится деинсталлятор программы. Если он попросит подтвердить — соглашайтесь; передумали — просто закройте его окно.', 'The program\'s uninstaller starts. Confirm in it if asked; to cancel, just close its window.')), h('p', { class: 'mono small' }, a.uninstall)), { ok: T('Запустить деинсталлятор', 'Run uninstaller'), danger: true });
  if (!ok) return;
  busyKey = a.key; render();
  toast(T(`Запущен деинсталлятор «${a.name}»…`, `Uninstaller of "${a.name}" started…`), 'info');
  const r = await run(ctx, 'programs', 'program-action.ps1', ['-Action', 'uninstall', '-Key', a.key]).promise;
  busyKey = null;
  if (r?.ok && !r.stillInstalled) { toast(T(`«${a.name}» удалена`, `"${a.name}" uninstalled`), 'good'); apps = apps.filter((x) => x.key !== a.key); }
  else if (r?.ok) toast(T(`«${a.name}» всё ещё в списке. Возможно, удаление отменено или требует перезагрузки.`, `"${a.name}" is still listed. The uninstall may have been cancelled or needs a restart.`), 'warning', 6000);
  render();
}

async function removeEntry(a) {
  if (a.scope === 'machine' && !isAdmin) {
    const go = await confirm(T('Нужны права администратора', 'Administrator rights needed'), T('Эта запись находится в общем разделе реестра. Перезапустить приложение от имени администратора?', 'This entry is in the machine-wide part of the registry. Restart the app as administrator?'), { ok: T('Перезапустить', 'Restart') });
    if (go) ctx.relaunch();
    return;
  }
  let withFolder = !!(a.location && !a.locMissing);
  const ok = await confirm(T(`Убрать запись «${a.name}»?`, `Remove the entry "${a.name}"?`), h('div', null,
    h('p', null, T('Запись будет удалена из списка установленных программ. Перед этим ветка реестра сохраняется в .reg-файл — его можно вернуть двойным кликом.', 'The entry is removed from the installed programs list. Its registry key is saved to a .reg file first; double-click it to restore.')),
    a.location && !a.locMissing ? checkbox(withFolder, (v) => { withFolder = v; }, `${T('Также переместить папку в Корзину', 'Also move the folder to the Recycle Bin')}: ${a.location}`) : h('p', { class: 'small dim' }, a.location ? T(`Папка ${a.location} уже отсутствует.`, `The folder ${a.location} is already gone.`) : '')), { ok: T('Убрать запись', 'Remove entry'), danger: true });
  if (!ok) return;
  const args = ['-Action', 'remove-entry', '-Key', a.key]; if (withFolder) args.push('-Folder');
  const r = await run(ctx, 'programs', 'program-action.ps1', args).promise;
  if (r?.ok) { toast(T('Запись удалена. Резервная копия сохранена.', 'Entry removed. A backup was saved.'), 'good'); apps = apps.filter((x) => x.key !== a.key); render(); }
  else if (r) toast(`${T('Не удалось', 'Failed')}: ${r.error}`, 'critical');
}
