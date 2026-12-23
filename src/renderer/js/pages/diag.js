import { h, card, btn, badge, table, tabs, clear, progressBlock, bytes, date, num, arr, toneIcon, countLabel, toast, ago } from '../ui.js';
import { icon } from '../icons.js';
import { run } from '../run.js';
import { isManual } from '../crashes.js';
import { T } from '../i18n.js';
import { hint, DEVICE_CLASSES, bugcheck } from '../knowledge.js';

let root, ctx, data = null, job = null, tab = 'summary';
const STEP_NAMES = {
  devices: T('Устройства', 'Devices'), drivers: T('Пакеты драйверов', 'Driver packages'), syslog: T('Системный журнал', 'System log'),
  crashes: T('Аварийные события', 'Crash events'), applog: T('Журнал приложений', 'Application log'), dumps: T('Дампы памяти', 'Memory dumps'),
  services: T('Службы', 'Services'), kdrivers: T('Драйверы ядра', 'Kernel drivers'), startup: T('Автозагрузка', 'Startup'),
  tasks: T('Планировщик заданий', 'Task Scheduler'), junk: T('Временные файлы', 'Temporary files'), updates: T('Обновления Windows', 'Windows Update'),
  power: T('Электропитание', 'Power'), path: T('Переменная PATH', 'PATH variable'), network: T('Сетевые адаптеры', 'Network adapters'),
};

export default {
  id: 'diag', title: T('Диагностика', 'Diagnostics'), icon: 'pulse',
  mount(el, c) { root = el; ctx = c; render(); },
};

function header() {
  return h('div', { class: 'page-h' },
    h('div', null, h('h1', null, T('Диагностика', 'Diagnostics')),
      h('p', null, T('Полная проверка: журналы, устройства, драйверы, службы, автозагрузка. Ничего не меняет.', 'A full check: event logs, devices, drivers, services, startup. Changes nothing.'))),
    h('div', { class: 'actions' },
      data && btn(T('Сохранить отчёт', 'Save report'), exportReport, { iconName: 'download' }),
      job ? btn(T('Остановить', 'Stop'), () => job.cancel(), { iconName: 'stop', kind: 'danger' }) : data && btn(T('Проверить снова', 'Check again'), start, { iconName: 'refresh', kind: 'primary' })));
}

function render() {
  clear(root).append(header());
  if (job) return;
  if (!data) {
    const last = ctx.store.history.diag;
    root.append(card(null, { cls: 'start-card' }, h('div', { class: 'start' },
      h('div', { class: 'start-ic' }, icon('pulse')),
      h('h2', null, T('Проверить компьютер', 'Check this PC')),
      h('p', null, T('Соберу ошибки из журналов Windows за 30 дней, найду сбойные устройства, службы без файлов, мёртвые задачи планировщика и всё остальное, что обычно смотрят вручную. Обычно 15–60 секунд.',
        'Collects Windows event log errors for 30 days, finds failing devices, services without files, dead scheduled tasks and everything else usually checked by hand. Takes 15–60 seconds.')),
      h('div', { class: 'bullets' }, [T('Журналы', 'Event logs'), T('Устройства', 'Devices'), T('Драйверы', 'Drivers'), T('Службы', 'Services'), T('Автозагрузка', 'Startup'), T('Обновления', 'Updates')].map((t) => badge(t, 'neutral'))),
      btn(T('Начать проверку', 'Start check'), start, { kind: 'primary', iconName: 'play', cls: 'btn-lg' }),
      last && h('p', { class: 'small dim' }, T(`Прошлая проверка ${ago(last.at)}: `, `Last check ${ago(last.at)}: `) + countLabel(last.issues, ['замечание', 'замечания', 'замечаний'], ['finding', 'findings'])))));
    return;
  }
  const iss = issues(data);
  const t = [
    { id: 'summary', label: T('Сводка', 'Summary'), count: iss.filter((x) => x.tone !== 'info' && x.tone !== 'good').length, tone: 'warning' },
    { id: 'devices', label: T('Устройства', 'Devices'), count: arr(data.devices?.problem).length },
    { id: 'syslog', label: T('Система', 'System'), count: data.syslog?.total },
    { id: 'apps', label: T('Приложения', 'Apps'), count: arr(data.applog?.appCrashes).reduce((a, x) => a + x.count, 0) },
    { id: 'services', label: T('Службы и драйверы', 'Services') },
    { id: 'startup', label: T('Автозагрузка', 'Startup'), count: arr(data.startup).filter((x) => x.enabled).length },
    { id: 'other', label: T('Прочее', 'Other') },
  ];
  const body = h('div', { class: 'stack' });
  root.append(h('div', { class: 'row', style: { marginBottom: '16px' } }, tabs(t, (id) => { tab = id; clear(body).append(...section(id, iss)); }, tab),
    h('span', { class: 'spacer' }), h('span', { class: 'small dim nowrap' }, `${T('Проверено', 'Checked')} ${date(data.generated)}`)), body);
  body.append(...section(tab, iss));
}

async function start() {
  const pb = progressBlock();
  job = run(ctx, 'diag', 'diag.ps1', [], (m) => { if (m.t === 'progress') pb.set(`${STEP_NAMES[m.step] || m.step}…`, m.i, m.n); });
  render();
  root.append(pb.el);
  const r = await job.promise;
  job = null;
  if (r) {
    data = r; tab = 'summary';
    const iss = issues(r).filter((x) => x.tone !== 'info' && x.tone !== 'good');
    ctx.saveHistory('diag', { at: r.generated, issues: iss.length });
    toast(T('Диагностика завершена', 'Diagnostics finished'), 'good');
    window.api.notify({ title: T('Диагностика завершена', 'Diagnostics finished'), page: 'diag',
      body: iss.length ? `${countLabel(iss.length, ['замечание', 'замечания', 'замечаний'], ['finding', 'findings'])}: ${iss[0].t}` : T('Проблем не найдено', 'No problems found') });
  }
  render();
}

// ---------- analysis ----------
function issues(d) {
  const out = [];
  const add = (tone, t, desc, tabId) => out.push({ tone, t, d: desc, tab: tabId });
  const pd = arr(d.devices?.problem);
  if (pd.length) add('warning', countLabel(pd.length, ['устройство работает с ошибкой', 'устройства работают с ошибкой', 'устройств работают с ошибкой'], ['device has an error', 'devices have errors']), pd.slice(0, 3).map((x) => x.name).join(', '), 'devices');
  const crashes = arr(d.crashes?.events);
  const kp = crashes.filter((e) => e.id === 41 && !(Number(e.bugcheck) === 0 && isManual(ctx, new Date(e.time).getTime())));
  if (kp.length) add('serious', countLabel(kp.length, ['аварийное выключение', 'аварийных выключения', 'аварийных выключений'], ['unexpected shutdown', 'unexpected shutdowns']) + T(' за 90 дней', ' in 90 days'),
    T(`Последнее — ${date(kp[0].time)}. Подробный разбор — в разделе «Сбои».`, `Last: ${date(kp[0].time)}. Details in Crashes.`), 'incidents');
  const whea = crashes.filter((e) => /WHEA/i.test(e.provider) && e.id !== 41);
  if (whea.length) add('serious', T(`Аппаратные ошибки WHEA: ${whea.length}`, `WHEA hardware errors: ${whea.length}`), T('Процессор/память/PCIe сообщали об ошибках. Проверьте разгон и температуры.', 'The CPU, memory or PCIe reported errors. Check overclocking and temperatures.'), 'syslog');
  const diskErr = crashes.filter((e) => /^(disk|stornvme|storahci|Ntfs|volmgr)$/i.test(e.provider));
  if (diskErr.length) add('serious', T(`Ошибки дисков/файловой системы: ${diskErr.length}`, `Disk or file system errors: ${diskErr.length}`), diskErr[0].msg, 'syslog');
  const dumps = arr(d.dumps);
  if (dumps.length) {
    const codes = [...new Set(dumps.map((x) => x.code).filter(Boolean))].map((c) => bugcheck(c).name);
    add('warning', countLabel(dumps.length, ['дамп памяти', 'дампа памяти', 'дампов памяти'], ['memory dump', 'memory dumps']), codes.length ? codes.join(', ') : d.isAdmin ? '' : T('Коды ошибок видны с правами администратора', 'Stop codes need administrator rights'), 'incidents');
  }
  const ac = arr(d.applog?.appCrashes);
  const totalCr = ac.reduce((a, x) => a + x.count, 0);
  if (totalCr) add(totalCr > 30 ? 'warning' : 'info', T(`Сбои и зависания программ: ${totalCr}`, `App crashes and hangs: ${totalCr}`), `${T('Чаще всего', 'Most often')}: ${ac.slice(0, 3).map((x) => x.app).join(', ')}`, 'apps');
  const ms = arr(d.services?.missing);
  if (ms.length) add('warning', countLabel(ms.length, ['служба без файла программы', 'службы без файла программы', 'служб без файла программы'], ['service without its program file', 'services without their program files']),
    T('Остатки удалённых программ: ', 'Leftovers of removed programs: ') + ms.slice(0, 3).map((x) => x.display || x.name).join(', '), 'services');
  const mt = arr(d.tasks).filter((x) => !x.exists);
  if (mt.length) add('warning', countLabel(mt.length, ['задача планировщика ссылается', 'задачи планировщика ссылаются', 'задач планировщика ссылаются'], ['scheduled task points', 'scheduled tasks point']) + T(' на удалённые файлы', ' to deleted files'),
    T('Их можно убрать в «Очистке»', 'Removable in Cleanup'), 'startup');
  const mp = arr(d.path).filter((x) => !x.exists);
  if (mp.length) add('info', T(`В PATH ${countLabel(mp.length, ['несуществующая папка', 'несуществующие папки', 'несуществующих папок'])}`, `PATH has ${countLabel(mp.length, null, ['missing folder', 'missing folders'])}`), mp.map((x) => x.dir).slice(0, 2).join('; '), 'other');
  if (d.devices?.ghostTotal > 40) add('info', T(`${d.devices.ghostTotal} отключённых (призрачных) устройств`, `${d.devices.ghostTotal} disconnected (ghost) devices`), T('Драйверы установлены, но сами устройства сейчас не подключены. Безопасно удаляются в «Очистке».', 'Drivers are installed but the devices are not connected now. Safe to remove in Cleanup.'), 'devices');
  const uf = arr(d.updates?.failures);
  if (uf.length) add('warning', T(`Неудачные установки обновлений: ${uf.length}`, `Failed update installs: ${uf.length}`), uf[0].msg, 'other');
  if (d.crashes?.throttling > 0) add('warning', T(`Троттлинг процессора прошивкой: ${d.crashes.throttling} раз за 30 дней`, `CPU throttled by firmware: ${d.crashes.throttling} times in 30 days`), T('Перегрев или ограничение питания', 'Overheating or a power limit'), 'syslog');
  const junk = arr(d.junk).reduce((a, x) => a + (/Installer$/i.test(x.path) ? 0 : x.size), 0);
  if (junk > 5 * 2 ** 30) add('info', T(`Временные файлы и кэши: ${bytes(junk)}`, `Temporary files and caches: ${bytes(junk)}`), T('Часть можно освободить в «Очистке»', 'Some of it can be freed in Cleanup'), 'other');
  if (d.power?.fastStartup === 1) add('info', T('Включён быстрый запуск Windows', 'Windows Fast Startup is on'), T('Иногда мешает обновлениям драйверов и вызывает странности после выключения', 'It sometimes blocks driver updates and causes odd behavior after shutdown'), 'other');
  if (!out.length) add('good', T('Проблем не найдено', 'No problems found'), T('Журналы и устройства в порядке', 'Event logs and devices are fine'));
  const order = { critical: 0, serious: 1, warning: 2, info: 3, good: 4 };
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}

function issueRow(x) {
  const goTab = () => {
    if (x.tab === 'incidents') return ctx.go('incidents');
    tab = x.tab; render();
  };
  return h('div', { class: 'issue' },
    h('span', { class: `c-${x.tone === 'info' ? 'accent' : x.tone}` }, icon(toneIcon[x.tone])),
    h('div', { class: 'issue-b' }, h('div', { class: 'issue-t' }, x.t), x.d && h('div', { class: 'issue-d' }, x.d)),
    x.tab && h('div', { class: 'issue-a' }, btn(T('Подробнее', 'Details'), goTab, { small: true, kind: 'ghost', iconName: 'chevron' })));
}

// ---------- sections ----------
const COUNT = T('Кол-во', 'Count');
const SOURCE = T('Источник', 'Source');
const SERVICE = T('Служба', 'Service');
const STARTUP_TYPE = T('Запуск', 'Startup');

function section(id, iss) {
  const d = data;
  switch (id) {
    case 'summary': {
      const counts = [
        [T('Ошибок в системном журнале', 'System log errors'), d.syslog?.total], [T('Ошибок в журнале приложений', 'Application log errors'), d.applog?.total],
        [T('Пакетов драйверов', 'Driver packages'), d.drivers?.count], [T('Установлено программ', 'Installed programs'), d.programs],
      ];
      return [
        card(T('Что найдено', 'Findings'), { iconName: 'list', sub: T('Отсортировано по важности', 'Most important first') }, iss.map(issueRow)),
        h('div', { class: 'grid g-4' }, counts.map(([l, v]) => h('section', { class: 'card stat' }, h('div', { class: 'stat-top' }, l), h('div', { class: 'stat-v' }, num(v ?? 0))))),
      ];
    }
    case 'devices': {
      const pd = arr(d.devices?.problem);
      const gb = arr(d.devices?.ghostByClass);
      const max = Math.max(1, ...gb.map((x) => x.count));
      return [
        card(T('Устройства с ошибками', 'Devices with errors'), { iconName: 'alert', sub: T('Подключены, но работают неправильно', 'Connected but not working properly'), actions: btn(T('Диспетчер устройств', 'Device Manager'), () => window.api.sys('devmgmt'), { small: true, kind: 'ghost', iconName: 'external' }) },
          table([{ label: T('Состояние', 'Status'), render: (r) => badge(r.status, r.status === 'Error' ? 'critical' : 'warning') }, { label: T('Класс', 'Class'), render: (r) => DEVICE_CLASSES[r.cls] || r.cls || '—' }, { label: T('Устройство', 'Device'), key: 'name' }, { label: T('Код', 'Code'), render: (r) => (r.code ? String(r.code) : '—'), cls: 'num' }], pd,
            { empty: T('Все подключённые устройства работают нормально', 'All connected devices work normally') })),
        card(`${T('Отключённые устройства', 'Disconnected devices')}: ${num(d.devices?.ghostTotal || 0)}`, { iconName: 'layers', sub: T('Драйверы установлены, но сами устройства сейчас не подключены. Удаляются в «Очистке».', 'Drivers are installed but the devices are not connected now. Removable in Cleanup.'), actions: btn(T('К очистке', 'To Cleanup'), () => ctx.go('clean'), { small: true, kind: 'ghost', iconName: 'chevron' }) },
          h('div', { class: 'bars' }, gb.map((g) => h('div', { class: 'bar-row', style: { gridTemplateColumns: '220px 1fr 50px' } },
            h('div', { class: 'bar-name' }, DEVICE_CLASSES[g.cls] || g.cls || T('Без класса', 'No class')),
            h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: { width: `${(100 * g.count) / max}%` } })),
            h('div', { class: 'bar-size' }, num(g.count)))))),
      ];
    }
    case 'syslog': {
      const ev = arr(d.crashes?.events);
      return [
        card(T('Ошибки системного журнала за 30 дней', 'System log errors, 30 days'), { iconName: 'list', sub: T(`Всего ${num(d.syslog?.total || 0)}, сгруппированы по источнику`, `${num(d.syslog?.total || 0)} in total, grouped by source`) },
          table([{ label: COUNT, render: (r) => h('span', { class: 'count-pill' }, num(r.count)), cls: 'num' }, { label: SOURCE, render: (r) => h('div', null, h('div', { style: { fontWeight: 600 } }, r.provider), h('div', { class: 'dim small' }, `ID ${r.id} · ${date(r.last)}`)) },
            { label: T('Сообщение', 'Message'), render: (r) => h('div', null, r.msg, hint(r.provider, r.id) && h('div', { class: 'small c-accent', style: { marginTop: '4px' } }, '💡 ' + hint(r.provider, r.id))) }], arr(d.syslog?.groups), { maxHeight: '520px' })),
        card(T('Аварийные и аппаратные события за 90 дней', 'Crash and hardware events, 90 days'), { iconName: 'bolt', sub: T('Kernel-Power, WHEA, ошибки дисков', 'Kernel-Power, WHEA, disk errors') },
          table([{ label: T('Время', 'Time'), render: (r) => date(r.time), cls: 'nowrap' }, { label: SOURCE, render: (r) => `${r.provider} (${r.id})` }, { label: T('Детали', 'Details'), render: (r) => (r.id === 41 ? `${bugcheck(r.bugcheck).name} — ${r.msg}` : r.msg) }], ev,
            { empty: T('Аварийных событий нет', 'No crash events'), maxHeight: '420px' })),
      ];
    }
    case 'apps':
      return [
        card(T('Сбои и зависания программ за 30 дней', 'App crashes and hangs, 30 days'), { iconName: 'bug', sub: T('События 1000 (падение) и 1002 (зависание)', 'Events 1000 (crash) and 1002 (hang)') },
          table([{ label: COUNT, render: (r) => h('span', { class: 'count-pill' }, num(r.count)), cls: 'num' }, { label: T('Тип', 'Type'), render: (r) => badge(r.kind === 'crash' ? T('Падение', 'Crash') : T('Зависание', 'Hang'), r.kind === 'crash' ? 'serious' : 'warning') },
            { label: T('Программа', 'Program'), key: 'app' }, { label: T('Модуль', 'Module'), render: (r) => r.module || '—' }, { label: T('Последний раз', 'Last'), render: (r) => date(r.last), cls: 'nowrap' }], arr(d.applog?.appCrashes),
            { empty: T('Программы не падали', 'No app crashes') })),
        card(T('Ошибки журнала приложений', 'Application log errors'), { iconName: 'list', sub: `${T('Всего', 'Total')} ${num(d.applog?.total || 0)}` },
          table([{ label: COUNT, render: (r) => h('span', { class: 'count-pill' }, num(r.count)), cls: 'num' }, { label: SOURCE, render: (r) => `${r.provider} (${r.id})` }, { label: T('Сообщение', 'Message'), key: 'msg' }], arr(d.applog?.groups), { maxHeight: '480px' })),
      ];
    case 'services':
      return [
        card(T('Службы, у которых нет файла программы', 'Services whose program file is missing'), { iconName: 'alert', sub: T('Обычно остаются после удаления программ', 'Usually left behind by removed programs') },
          table([{ label: SERVICE, render: (r) => h('div', null, h('b', null, r.display || r.name), h('div', { class: 'dim small' }, r.name)) }, { label: STARTUP_TYPE, key: 'mode' }, { label: T('Путь', 'Path'), render: (r) => h('span', { class: 'mono' }, r.path) }], arr(d.services?.missing),
            { empty: T('Таких служб нет', 'None') })),
        card(T('Автоматические службы, которые сейчас остановлены', 'Automatic services that are stopped'), { iconName: 'power', sub: T('Многие из них запускаются по требованию — это нормально. Подозрительны те, у кого код выхода не 0.', 'Many start on demand, which is normal. Suspicious are those with a non-zero exit code.') },
          table([{ label: SERVICE, render: (r) => h('div', null, h('b', null, r.display), h('div', { class: 'dim small' }, r.name)) }, { label: T('Код выхода', 'Exit code'), render: (r) => (r.exit ? badge(String(r.exit), 'warning') : h('span', { class: 'dim' }, '0')), cls: 'num' }], arr(d.services?.stopped).sort((a, b) => (b.exit ? 1 : 0) - (a.exit ? 1 : 0)), { maxHeight: '360px' })),
        card(T('Сторонние драйверы ядра', 'Third-party kernel drivers'), { iconName: 'cpu', sub: T('Не от Microsoft. Хорошо видно остатки старого железа и софта.', 'Not from Microsoft. Shows leftovers of old hardware and software.') },
          table([{ label: T('Производитель', 'Vendor'), key: 'company' }, { label: T('Драйвер', 'Driver'), render: (r) => h('div', null, h('b', null, r.name), h('div', { class: 'dim small' }, r.desc || '')) }, { label: STARTUP_TYPE, key: 'start' },
            { label: T('Состояние', 'State'), render: (r) => badge(r.state === 'Running' ? T('Работает', 'Running') : T('Остановлен', 'Stopped'), r.state === 'Running' ? 'good' : 'neutral') }, { label: T('Дата файла', 'File date'), render: (r) => date(r.date, false) }], arr(d.kdrivers), { maxHeight: '420px' })),
        card(`${T('Пакеты драйверов в хранилище', 'Driver packages in the store')}: ${num(d.drivers?.count || 0)}`, { iconName: 'box', sub: T('Неиспользуемые и устаревшие можно удалить в «Очистке»', 'Unused and outdated ones are removable in Cleanup') },
          table([{ label: 'INF', key: 'oem', cls: 'mono' }, { label: T('Оригинал', 'Original'), key: 'orig' }, { label: T('Поставщик', 'Provider'), key: 'provider' }, { label: T('Класс', 'Class'), key: 'cls' }, { label: T('Версия', 'Version'), key: 'ver' }, { label: T('Дата', 'Date'), render: (r) => date(r.date, false) }], arr(d.drivers?.list), { maxHeight: '420px' })),
      ];
    case 'startup':
      return [
        card(T('Программы в автозагрузке', 'Startup programs'), { iconName: 'power', actions: btn(T('Настроить', 'Manage'), () => window.api.sys('startup'), { small: true, kind: 'ghost', iconName: 'external' }) },
          table([{ label: T('Состояние', 'State'), render: (r) => badge(r.enabled ? T('Включена', 'On') : T('Отключена', 'Off'), r.enabled ? 'good' : 'neutral') }, { label: T('Название', 'Name'), render: (r) => h('b', null, r.name) }, { label: T('Команда', 'Command'), render: (r) => h('span', { class: 'mono' }, r.command) }], arr(d.startup))),
        card(T('Сторонние задачи планировщика', 'Third-party scheduled tasks'), { iconName: 'clock', sub: T('Задачи с отсутствующим файлом можно удалить в «Очистке»', 'Tasks with a missing file are removable in Cleanup') },
          table([{ label: T('Файл', 'File'), render: (r) => badge(r.exists ? T('есть', 'found') : T('НЕТ', 'MISSING'), r.exists ? 'good' : 'critical') }, { label: T('Задача', 'Task'), key: 'task' }, { label: T('Запускает', 'Runs'), render: (r) => h('span', { class: 'mono' }, r.exe || '—') }], arr(d.tasks).sort((a, b) => a.exists - b.exists))),
      ];
    case 'other':
      return [
        h('div', { class: 'grid g-2' },
          card(T('Временные файлы и кэши', 'Temporary files and caches'), { iconName: 'trash' },
            table([{ label: T('Папка', 'Folder'), render: (r) => h('span', { class: 'mono' }, r.path) }, { label: T('Размер', 'Size'), render: (r) => bytes(r.size), cls: 'num' }, { label: '', cls: 'act', render: (r) => h('button', { class: 'icon-btn', title: T('Открыть', 'Open'), onclick: () => window.api.openPath(r.path) }, icon('folder-open')) }], arr(d.junk).sort((a, b) => b.size - a.size))),
          card(T('Обновления Windows', 'Windows Update'), { iconName: 'download' },
            table([{ label: 'KB', key: 'id' }, { label: T('Тип', 'Type'), key: 'desc' }, { label: T('Установлено', 'Installed'), render: (r) => date(r.date, false) }], arr(d.updates?.hotfixes)),
            arr(d.updates?.failures).length ? h('div', { style: { marginTop: '12px' } }, table([{ label: T('Ошибка установки', 'Install failure'), render: (r) => h('div', null, h('div', { class: 'dim small' }, date(r.time)), r.msg) }], arr(d.updates.failures)))
              : h('p', { class: 'small c-good' }, T('Ошибок установки обновлений за 60 дней нет', 'No failed update installs in 60 days')))),
        h('div', { class: 'grid g-2' },
          card(T('Электропитание', 'Power'), { iconName: 'power' },
            h('dl', { class: 'kv' }, h('dt', null, T('Схема', 'Plan')), h('dd', null, (d.power?.scheme || '').replace(/^.*\((.*)\).*$/, '$1')),
              h('dt', null, T('Быстрый запуск', 'Fast Startup')), h('dd', null, d.power?.fastStartup === 1 ? T('Включён', 'On') : T('Выключен', 'Off')),
              h('dt', null, T('Гибернация', 'Hibernation')), h('dd', null, d.power?.hiberfil ? T('Включена (hiberfil.sys занимает место)', 'On (hiberfil.sys takes space)') : T('Выключена', 'Off'))),
            h('pre', { class: 'out', style: { marginTop: '12px', maxHeight: '180px' } }, d.power?.sleepStates || '')),
          card(T('Сетевые адаптеры', 'Network adapters'), { iconName: 'net' },
            table([{ label: T('Адаптер', 'Adapter'), render: (r) => h('div', null, h('b', null, r.name), h('div', { class: 'dim small' }, r.desc)) },
              { label: T('Статус', 'Status'), render: (r) => badge(r.status === 'Up' ? T('Подключён', 'Connected') : r.status === 'Disconnected' ? T('Отключён', 'Disconnected') : r.status, r.status === 'Up' ? 'good' : 'neutral') }, { label: T('Скорость', 'Speed'), key: 'speed', cls: 'num' }], arr(d.network)))),
        card(T('Переменная PATH', 'PATH variable'), { iconName: 'terminal', sub: T('Несуществующие папки подсвечены', 'Missing folders are highlighted') },
          table([{ label: '', render: (r) => (r.exists ? h('span', { class: 'c-good' }, icon('check')) : h('span', { class: 'c-warning' }, icon('alert'))) }, { label: T('Область', 'Scope'), render: (r) => (r.scope === 'Machine' ? T('Система', 'System') : T('Пользователь', 'User')) },
            { label: T('Папка', 'Folder'), render: (r) => h('span', { class: `mono ${r.exists ? '' : 'c-warning'}` }, r.dir) }], arr(d.path).sort((a, b) => a.exists - b.exists), { maxHeight: '400px' })),
      ];
  }
  return [];
}

// ---------- text report ----------
async function exportReport() {
  const d = data;
  const L = [];
  const sec = (t) => L.push('', `==================== ${t} ====================`);
  L.push(T('PC Doctor — отчёт диагностики', 'PC Doctor diagnostics report'), `${T('Сформирован', 'Generated')}: ${date(d.generated)}   ${T('Администратор', 'Administrator')}: ${d.isAdmin ? T('да', 'yes') : T('нет', 'no')}`);
  sec(T('Сводка', 'Summary')); for (const x of issues(d)) L.push(`[${x.tone}] ${x.t}${x.d ? ' — ' + x.d : ''}`);
  sec(T('Устройства с ошибками', 'Devices with errors')); for (const x of arr(d.devices?.problem)) L.push(`${x.status}\t${x.cls}\t${x.name}\t${x.id}`);
  sec(`${T('Отключённые устройства', 'Disconnected devices')}: ${d.devices?.ghostTotal}`); for (const x of arr(d.devices?.ghostByClass)) L.push(`${String(x.count).padStart(5)}  ${x.cls}`);
  sec(T('Системный журнал: ошибки за 30 дней', 'System log: errors, 30 days')); for (const x of arr(d.syslog?.groups)) L.push(`${String(x.count).padStart(5)}  ${x.provider} ${x.id}  ${date(x.last)}  ${x.msg}`);
  sec(T('Аварийные события за 90 дней', 'Crash events, 90 days')); for (const x of arr(d.crashes?.events)) L.push(`${date(x.time)}  ${x.provider} ${x.id}  ${x.msg}`);
  L.push(`${T('Троттлинг CPU (Kernel-Processor-Power 37) за 30 дней', 'CPU throttling (Kernel-Processor-Power 37), 30 days')}: ${d.crashes?.throttling}`);
  sec(T('Дампы', 'Dumps')); for (const x of arr(d.dumps)) L.push(`${date(x.time)}  ${x.code || '?'} ${x.code ? bugcheck(x.code).name : ''}  ${arr(x.params).join(' ')}  ${x.path}`);
  sec(T('Сбои программ', 'App crashes')); for (const x of arr(d.applog?.appCrashes)) L.push(`${String(x.count).padStart(5)}  ${x.kind}  ${x.app}  ${x.module || ''}`);
  sec(T('Журнал приложений', 'Application log')); for (const x of arr(d.applog?.groups)) L.push(`${String(x.count).padStart(5)}  ${x.provider} ${x.id}  ${x.msg}`);
  sec(T('Службы без файла', 'Services without a file')); for (const x of arr(d.services?.missing)) L.push(`${x.name}  ${x.mode}  ${x.path}`);
  sec(T('Остановленные автоматические службы', 'Stopped automatic services')); for (const x of arr(d.services?.stopped)) L.push(`${x.name}  exit=${x.exit}  ${x.display}`);
  sec(T('Сторонние драйверы ядра', 'Third-party kernel drivers')); for (const x of arr(d.kdrivers)) L.push(`${x.company}\t${x.name}\t${x.start}\t${x.state}\t${x.desc || ''}`);
  sec(T('Пакеты драйверов', 'Driver packages')); for (const x of arr(d.drivers?.list)) L.push(`${x.oem}\t${x.orig}\t${x.provider}\t${x.cls}\t${x.ver}\t${date(x.date, false)}`);
  sec(T('Автозагрузка', 'Startup')); for (const x of arr(d.startup)) L.push(`${x.enabled ? T('вкл ', 'on ') : T('выкл', 'off')}  ${x.name}  ${x.command}`);
  sec(T('Задачи планировщика', 'Scheduled tasks')); for (const x of arr(d.tasks)) L.push(`${x.exists ? 'ok     ' : 'MISSING'}  ${x.task}  ${x.exe || ''}`);
  sec(T('Временные файлы', 'Temporary files')); for (const x of arr(d.junk)) L.push(`${bytes(x.size).padStart(10)}  ${x.path}`);
  sec(T('Обновления', 'Updates')); for (const x of arr(d.updates?.hotfixes)) L.push(`${x.id}  ${x.desc}  ${date(x.date, false)}`); for (const x of arr(d.updates?.failures)) L.push(`FAIL ${date(x.time)} ${x.msg}`);
  sec(T('Электропитание', 'Power')); L.push(d.power?.scheme || '', `${T('Быстрый запуск', 'Fast Startup')}: ${d.power?.fastStartup}`, d.power?.sleepStates || '');
  sec(T('Сеть', 'Network')); for (const x of arr(d.network)) L.push(`${x.name}  ${x.desc}  ${x.status}  ${x.speed}`);
  sec('PATH'); for (const x of arr(d.path)) L.push(`${x.exists ? '  ok   ' : 'MISSING'}  ${x.scope}  ${x.dir}`);
  const stamp = new Date().toISOString().slice(0, 10);
  const p = await window.api.saveReport(`pc-doctor-report-${stamp}.txt`, L.join('\r\n'));
  if (p) toast(T('Отчёт сохранён', 'Report saved'), 'good');
}
