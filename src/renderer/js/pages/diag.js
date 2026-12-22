import { h, card, btn, badge, table, tabs, clear, progressBlock, bytes, date, num, arr, toneIcon, countLabel, toast, ago } from '../ui.js';
import { icon } from '../icons.js';
import { run } from '../run.js';
import { hint, DEVICE_CLASSES, bugcheck } from '../knowledge.js';

let root, ctx, data = null, job = null, tab = 'summary';
const STEP_NAMES = {
  devices: 'Устройства', drivers: 'Пакеты драйверов', syslog: 'Системный журнал', crashes: 'Аварийные события', applog: 'Журнал приложений', dumps: 'Дампы памяти',
  services: 'Службы', kdrivers: 'Драйверы ядра', startup: 'Автозагрузка', tasks: 'Планировщик заданий', junk: 'Временные файлы', updates: 'Обновления Windows',
  power: 'Электропитание', path: 'Переменная PATH', network: 'Сетевые адаптеры',
};

export default {
  id: 'diag', title: 'Диагностика', icon: 'pulse',
  mount(el, c) { root = el; ctx = c; render(); },
};

function header() {
  return h('div', { class: 'page-h' },
    h('div', null, h('h1', null, 'Диагностика'), h('p', null, 'Полная проверка: журналы, устройства, драйверы, службы, автозагрузка. Ничего не меняет.')),
    h('div', { class: 'actions' },
      data && btn('Сохранить отчёт', exportReport, { iconName: 'download' }),
      job ? btn('Остановить', () => job.cancel(), { iconName: 'stop', kind: 'danger' }) : data && btn('Проверить снова', start, { iconName: 'refresh', kind: 'primary' })));
}

function render() {
  clear(root).append(header());
  if (job) return;
  if (!data) {
    const last = ctx.store.history.diag;
    root.append(card(null, { cls: 'start-card' }, h('div', { class: 'start' },
      h('div', { class: 'start-ic' }, icon('pulse')),
      h('h2', null, 'Проверить компьютер'),
      h('p', null, 'Соберу ошибки из журналов Windows за 30 дней, найду сбойные устройства, службы без файлов, мёртвые задачи планировщика и всё остальное, что мы раньше смотрели вручную. Обычно 15–60 секунд.'),
      h('div', { class: 'bullets' }, ['Журналы', 'Устройства', 'Драйверы', 'Службы', 'Автозагрузка', 'Обновления'].map((t) => badge(t, 'neutral'))),
      btn('Начать проверку', start, { kind: 'primary', iconName: 'play', cls: 'btn-lg' }),
      last && h('p', { class: 'small dim' }, `Прошлая проверка ${ago(last.at)}: ${countLabel(last.issues, 'замечание', 'замечания', 'замечаний')}`))));
    return;
  }
  const iss = issues(data);
  const t = [
    { id: 'summary', label: 'Сводка', count: iss.filter((x) => x.tone !== 'info' && x.tone !== 'good').length, tone: 'warning' },
    { id: 'devices', label: 'Устройства', count: arr(data.devices?.problem).length },
    { id: 'syslog', label: 'Система', count: data.syslog?.total },
    { id: 'apps', label: 'Приложения', count: arr(data.applog?.appCrashes).reduce((a, x) => a + x.count, 0) },
    { id: 'services', label: 'Службы и драйверы' },
    { id: 'startup', label: 'Автозагрузка', count: arr(data.startup).filter((x) => x.enabled).length },
    { id: 'other', label: 'Прочее' },
  ];
  const body = h('div', { class: 'stack' });
  root.append(h('div', { class: 'row', style: { marginBottom: '16px' } }, tabs(t, (id) => { tab = id; clear(body).append(...section(id, iss)); }, tab),
    h('span', { class: 'spacer' }), h('span', { class: 'small dim' }, `Проверено ${date(data.generated)}`)), body);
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
    toast('Диагностика завершена', 'good');
  }
  render();
}

// ---------- analysis ----------
function issues(d) {
  const out = [];
  const add = (tone, t, desc, tabId) => out.push({ tone, t, d: desc, tab: tabId });
  const pd = arr(d.devices?.problem);
  if (pd.length) add('warning', countLabel(pd.length, 'устройство работает с ошибкой', 'устройства работают с ошибкой', 'устройств работают с ошибкой'), pd.slice(0, 3).map((x) => x.name).join(', '), 'devices');
  const crashes = arr(d.crashes?.events);
  const kp = crashes.filter((e) => e.id === 41);
  if (kp.length) add('serious', `${countLabel(kp.length, 'аварийное выключение', 'аварийных выключения', 'аварийных выключений')} за 90 дней`, `Последнее — ${date(kp[0].time)}. Подробный разбор — в разделе «Сбои».`, 'incidents');
  const whea = crashes.filter((e) => /WHEA/i.test(e.provider) && e.id !== 41);
  if (whea.length) add('serious', `Аппаратные ошибки WHEA: ${whea.length}`, 'Процессор/память/PCIe сообщали об ошибках. Проверьте разгон и температуры.', 'syslog');
  const diskErr = crashes.filter((e) => /^(disk|stornvme|storahci|Ntfs|volmgr)$/i.test(e.provider));
  if (diskErr.length) add('serious', `Ошибки дисков/файловой системы: ${diskErr.length}`, diskErr[0].msg, 'syslog');
  const dumps = arr(d.dumps);
  if (dumps.length) {
    const codes = [...new Set(dumps.map((x) => x.code).filter(Boolean))].map((c) => bugcheck(c).name);
    add('warning', countLabel(dumps.length, 'дамп памяти', 'дампа памяти', 'дампов памяти'), codes.length ? codes.join(', ') : d.isAdmin ? '' : 'Коды ошибок видны с правами администратора', 'incidents');
  }
  const ac = arr(d.applog?.appCrashes);
  const totalCr = ac.reduce((a, x) => a + x.count, 0);
  if (totalCr) add(totalCr > 30 ? 'warning' : 'info', `Сбои и зависания программ: ${totalCr}`, `Чаще всего: ${ac.slice(0, 3).map((x) => x.app).join(', ')}`, 'apps');
  const ms = arr(d.services?.missing);
  if (ms.length) add('warning', countLabel(ms.length, 'служба без файла программы', 'службы без файла программы', 'служб без файла программы'), 'Остатки удалённых программ: ' + ms.slice(0, 3).map((x) => x.display || x.name).join(', '), 'services');
  const mt = arr(d.tasks).filter((x) => !x.exists);
  if (mt.length) add('warning', countLabel(mt.length, 'задача планировщика ссылается', 'задачи планировщика ссылаются', 'задач планировщика ссылаются') + ' на удалённые файлы', 'Их можно убрать в «Очистке»', 'startup');
  const mp = arr(d.path).filter((x) => !x.exists);
  if (mp.length) add('info', `В PATH ${countLabel(mp.length, 'несуществующая папка', 'несуществующие папки', 'несуществующих папок')}`, mp.map((x) => x.dir).slice(0, 2).join('; '), 'other');
  if (d.devices?.ghostTotal > 40) add('info', `${d.devices.ghostTotal} отключённых (призрачных) устройств`, 'Остатки старого железа. Безопасно удаляются в «Очистке».', 'devices');
  const uf = arr(d.updates?.failures);
  if (uf.length) add('warning', `Неудачные установки обновлений: ${uf.length}`, uf[0].msg, 'other');
  if (d.crashes?.throttling > 0) add('warning', `Троттлинг процессора прошивкой: ${d.crashes.throttling} раз за 30 дней`, 'Перегрев или ограничение питания', 'syslog');
  const junk = arr(d.junk).reduce((a, x) => a + (/Installer$/i.test(x.path) ? 0 : x.size), 0);
  if (junk > 5 * 2 ** 30) add('info', `Временные файлы и кэши: ${bytes(junk)}`, 'Часть можно освободить в «Очистке»', 'other');
  if (d.power?.fastStartup === 1) add('info', 'Включён быстрый запуск Windows', 'Иногда мешает обновлениям драйверов и вызывает странности после выключения', 'other');
  if (!out.length) add('good', 'Проблем не найдено', 'Журналы и устройства в порядке');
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
    x.tab && h('div', { class: 'issue-a' }, btn('Подробнее', goTab, { small: true, kind: 'ghost', iconName: 'chevron' })));
}

// ---------- sections ----------
function section(id, iss) {
  const d = data;
  switch (id) {
    case 'summary': {
      const counts = [
        ['Ошибок в системном журнале', d.syslog?.total, 'syslog'], ['Ошибок в журнале приложений', d.applog?.total, 'apps'],
        ['Пакетов драйверов', d.drivers?.count, 'services'], ['Установлено программ', d.programs, null],
      ];
      return [
        card('Что найдено', { iconName: 'list', sub: 'Отсортировано по важности' }, iss.map(issueRow)),
        h('div', { class: 'grid g-4' }, counts.map(([l, v]) => h('section', { class: 'card stat' }, h('div', { class: 'stat-top' }, l), h('div', { class: 'stat-v' }, num(v ?? 0))))),
      ];
    }
    case 'devices': {
      const pd = arr(d.devices?.problem);
      const gb = arr(d.devices?.ghostByClass);
      const max = Math.max(1, ...gb.map((x) => x.count));
      return [
        card('Устройства с ошибками', { iconName: 'alert', sub: 'Подключены, но работают неправильно', actions: btn('Диспетчер устройств', () => window.api.sys('devmgmt'), { small: true, kind: 'ghost', iconName: 'external' }) },
          table([{ label: 'Состояние', render: (r) => badge(r.status, r.status === 'Error' ? 'critical' : 'warning') }, { label: 'Класс', render: (r) => DEVICE_CLASSES[r.cls] || r.cls || '—' }, { label: 'Устройство', key: 'name' }, { label: 'Код', render: (r) => (r.code ? String(r.code) : '—'), cls: 'num' }], pd, { empty: 'Все подключённые устройства работают нормально' })),
        card(`Отключённые устройства: ${num(d.devices?.ghostTotal || 0)}`, { iconName: 'layers', sub: 'Когда-то подключались, сейчас отсутствуют. Удаляются в «Очистке».', actions: btn('К очистке', () => ctx.go('clean'), { small: true, kind: 'ghost', iconName: 'chevron' }) },
          h('div', { class: 'bars' }, gb.map((g) => h('div', { class: 'bar-row', style: { gridTemplateColumns: '220px 1fr 50px' } },
            h('div', { class: 'bar-name' }, DEVICE_CLASSES[g.cls] || g.cls || 'Без класса'),
            h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: { width: `${(100 * g.count) / max}%` } })),
            h('div', { class: 'bar-size' }, num(g.count)))))),
      ];
    }
    case 'syslog': {
      const ev = arr(d.crashes?.events);
      return [
        card('Ошибки системного журнала за 30 дней', { iconName: 'list', sub: `Всего ${num(d.syslog?.total || 0)}, сгруппированы по источнику` },
          table([{ label: 'Кол-во', render: (r) => h('span', { class: 'count-pill' }, num(r.count)), cls: 'num' }, { label: 'Источник', render: (r) => h('div', null, h('div', { style: { fontWeight: 600 } }, r.provider), h('div', { class: 'dim small' }, `ID ${r.id} · ${date(r.last)}`)) },
            { label: 'Сообщение', render: (r) => h('div', null, r.msg, hint(r.provider, r.id) && h('div', { class: 'small c-accent', style: { marginTop: '4px' } }, '💡 ' + hint(r.provider, r.id))) }], arr(d.syslog?.groups), { maxHeight: '520px' })),
        card('Аварийные и аппаратные события за 90 дней', { iconName: 'bolt', sub: 'Kernel-Power, WHEA, ошибки дисков' },
          table([{ label: 'Время', render: (r) => date(r.time), cls: 'nowrap' }, { label: 'Источник', render: (r) => `${r.provider} (${r.id})` }, { label: 'Детали', render: (r) => (r.id === 41 ? `${bugcheck(r.bugcheck).name} — ${r.msg}` : r.msg) }], ev, { empty: 'Аварийных событий нет', maxHeight: '420px' })),
      ];
    }
    case 'apps':
      return [
        card('Сбои и зависания программ за 30 дней', { iconName: 'bug', sub: 'События 1000 (падение) и 1002 (зависание)' },
          table([{ label: 'Кол-во', render: (r) => h('span', { class: 'count-pill' }, num(r.count)), cls: 'num' }, { label: 'Тип', render: (r) => badge(r.kind === 'crash' ? 'Падение' : 'Зависание', r.kind === 'crash' ? 'serious' : 'warning') },
            { label: 'Программа', key: 'app' }, { label: 'Модуль', render: (r) => r.module || '—' }, { label: 'Последний раз', render: (r) => date(r.last), cls: 'nowrap' }], arr(d.applog?.appCrashes), { empty: 'Программы не падали' })),
        card('Ошибки журнала приложений', { iconName: 'list', sub: `Всего ${num(d.applog?.total || 0)}` },
          table([{ label: 'Кол-во', render: (r) => h('span', { class: 'count-pill' }, num(r.count)), cls: 'num' }, { label: 'Источник', render: (r) => `${r.provider} (${r.id})` }, { label: 'Сообщение', key: 'msg' }], arr(d.applog?.groups), { maxHeight: '480px' })),
      ];
    case 'services':
      return [
        card('Службы, у которых нет файла программы', { iconName: 'alert', sub: 'Обычно остаются после удаления программ' },
          table([{ label: 'Служба', render: (r) => h('div', null, h('b', null, r.display || r.name), h('div', { class: 'dim small' }, r.name)) }, { label: 'Запуск', key: 'mode' }, { label: 'Путь', render: (r) => h('span', { class: 'mono' }, r.path) }], arr(d.services?.missing), { empty: 'Таких служб нет' })),
        card('Автоматические службы, которые сейчас остановлены', { iconName: 'power', sub: 'Многие из них запускаются по требованию — это нормально. Подозрительны те, у кого код выхода не 0.' },
          table([{ label: 'Служба', render: (r) => h('div', null, h('b', null, r.display), h('div', { class: 'dim small' }, r.name)) }, { label: 'Код выхода', render: (r) => (r.exit ? badge(String(r.exit), 'warning') : h('span', { class: 'dim' }, '0')), cls: 'num' }], arr(d.services?.stopped).sort((a, b) => (b.exit ? 1 : 0) - (a.exit ? 1 : 0)), { maxHeight: '360px' })),
        card('Сторонние драйверы ядра', { iconName: 'cpu', sub: 'Не от Microsoft. Хорошо видно остатки старого железа и софта.' },
          table([{ label: 'Производитель', key: 'company' }, { label: 'Драйвер', render: (r) => h('div', null, h('b', null, r.name), h('div', { class: 'dim small' }, r.desc || '')) }, { label: 'Запуск', key: 'start' }, { label: 'Состояние', render: (r) => badge(r.state === 'Running' ? 'Работает' : 'Остановлен', r.state === 'Running' ? 'good' : 'neutral') }, { label: 'Дата файла', render: (r) => date(r.date, false) }], arr(d.kdrivers), { maxHeight: '420px' })),
        card(`Пакеты драйверов в хранилище: ${num(d.drivers?.count || 0)}`, { iconName: 'box', sub: 'Неиспользуемые и устаревшие можно удалить в «Очистке»' },
          table([{ label: 'INF', key: 'oem', cls: 'mono' }, { label: 'Оригинал', key: 'orig' }, { label: 'Поставщик', key: 'provider' }, { label: 'Класс', key: 'cls' }, { label: 'Версия', key: 'ver' }, { label: 'Дата', render: (r) => date(r.date, false) }], arr(d.drivers?.list), { maxHeight: '420px' })),
      ];
    case 'startup':
      return [
        card('Программы в автозагрузке', { iconName: 'power', actions: btn('Настроить', () => window.api.sys('startup'), { small: true, kind: 'ghost', iconName: 'external' }) },
          table([{ label: 'Состояние', render: (r) => badge(r.enabled ? 'Включена' : 'Отключена', r.enabled ? 'good' : 'neutral') }, { label: 'Название', render: (r) => h('b', null, r.name) }, { label: 'Команда', render: (r) => h('span', { class: 'mono' }, r.command) }], arr(d.startup))),
        card('Сторонние задачи планировщика', { iconName: 'clock', sub: 'Задачи с отсутствующим файлом можно удалить в «Очистке»' },
          table([{ label: 'Файл', render: (r) => badge(r.exists ? 'есть' : 'НЕТ', r.exists ? 'good' : 'critical') }, { label: 'Задача', key: 'task' }, { label: 'Запускает', render: (r) => h('span', { class: 'mono' }, r.exe || '—') }], arr(d.tasks).sort((a, b) => a.exists - b.exists))),
      ];
    case 'other':
      return [
        h('div', { class: 'grid g-2' },
          card('Временные файлы и кэши', { iconName: 'trash' },
            table([{ label: 'Папка', render: (r) => h('span', { class: 'mono' }, r.path) }, { label: 'Размер', render: (r) => bytes(r.size), cls: 'num' }, { label: '', cls: 'act', render: (r) => h('button', { class: 'icon-btn', title: 'Открыть', onclick: () => window.api.openPath(r.path) }, icon('folder-open')) }], arr(d.junk).sort((a, b) => b.size - a.size))),
          card('Обновления Windows', { iconName: 'download' },
            table([{ label: 'KB', key: 'id' }, { label: 'Тип', key: 'desc' }, { label: 'Установлено', render: (r) => date(r.date, false) }], arr(d.updates?.hotfixes)),
            arr(d.updates?.failures).length ? h('div', { style: { marginTop: '12px' } }, table([{ label: 'Ошибка установки', render: (r) => h('div', null, h('div', { class: 'dim small' }, date(r.time)), r.msg) }], arr(d.updates.failures))) : h('p', { class: 'small c-good' }, 'Ошибок установки обновлений за 60 дней нет'))),
        h('div', { class: 'grid g-2' },
          card('Электропитание', { iconName: 'power' },
            h('dl', { class: 'kv' }, h('dt', null, 'Схема'), h('dd', null, (d.power?.scheme || '').replace(/^.*\((.*)\).*$/, '$1')),
              h('dt', null, 'Быстрый запуск'), h('dd', null, d.power?.fastStartup === 1 ? 'Включён' : 'Выключен'),
              h('dt', null, 'Гибернация'), h('dd', null, d.power?.hiberfil ? 'Включена (hiberfil.sys занимает место)' : 'Выключена')),
            h('pre', { class: 'out', style: { marginTop: '12px', maxHeight: '180px' } }, d.power?.sleepStates || '')),
          card('Сетевые адаптеры', { iconName: 'net' },
            table([{ label: 'Адаптер', render: (r) => h('div', null, h('b', null, r.name), h('div', { class: 'dim small' }, r.desc)) }, { label: 'Статус', render: (r) => badge(r.status === 'Up' ? 'Подключён' : r.status === 'Disconnected' ? 'Отключён' : r.status, r.status === 'Up' ? 'good' : 'neutral') }, { label: 'Скорость', key: 'speed', cls: 'num' }], arr(d.network)))),
        card('Переменная PATH', { iconName: 'terminal', sub: 'Несуществующие папки подсвечены' },
          table([{ label: '', render: (r) => (r.exists ? h('span', { class: 'c-good' }, icon('check')) : h('span', { class: 'c-warning' }, icon('alert'))) }, { label: 'Область', render: (r) => (r.scope === 'Machine' ? 'Система' : 'Пользователь') }, { label: 'Папка', render: (r) => h('span', { class: `mono ${r.exists ? '' : 'c-warning'}` }, r.dir) }], arr(d.path).sort((a, b) => a.exists - b.exists), { maxHeight: '400px' })),
      ];
  }
  return [];
}

// ---------- text report ----------
async function exportReport() {
  const d = data;
  const L = [];
  const sec = (t) => L.push('', `==================== ${t} ====================`);
  L.push(`PC Doctor — отчёт диагностики`, `Сформирован: ${date(d.generated)}   Администратор: ${d.isAdmin ? 'да' : 'нет'}`);
  sec('Сводка'); for (const x of issues(d)) L.push(`[${x.tone}] ${x.t}${x.d ? ' — ' + x.d : ''}`);
  sec('Устройства с ошибками'); for (const x of arr(d.devices?.problem)) L.push(`${x.status}\t${x.cls}\t${x.name}\t${x.id}`);
  sec(`Отключённые устройства: ${d.devices?.ghostTotal}`); for (const x of arr(d.devices?.ghostByClass)) L.push(`${String(x.count).padStart(5)}  ${x.cls}`);
  sec('Системный журнал: ошибки за 30 дней'); for (const x of arr(d.syslog?.groups)) L.push(`${String(x.count).padStart(5)}  ${x.provider} ${x.id}  ${date(x.last)}  ${x.msg}`);
  sec('Аварийные события за 90 дней'); for (const x of arr(d.crashes?.events)) L.push(`${date(x.time)}  ${x.provider} ${x.id}  ${x.msg}`);
  L.push(`Троттлинг CPU (Kernel-Processor-Power 37) за 30 дней: ${d.crashes?.throttling}`);
  sec('Дампы'); for (const x of arr(d.dumps)) L.push(`${date(x.time)}  ${x.code || '?'} ${x.code ? bugcheck(x.code).name : ''}  ${arr(x.params).join(' ')}  ${x.path}`);
  sec('Сбои программ'); for (const x of arr(d.applog?.appCrashes)) L.push(`${String(x.count).padStart(5)}  ${x.kind}  ${x.app}  ${x.module || ''}`);
  sec('Журнал приложений'); for (const x of arr(d.applog?.groups)) L.push(`${String(x.count).padStart(5)}  ${x.provider} ${x.id}  ${x.msg}`);
  sec('Службы без файла'); for (const x of arr(d.services?.missing)) L.push(`${x.name}  ${x.mode}  ${x.path}`);
  sec('Остановленные автоматические службы'); for (const x of arr(d.services?.stopped)) L.push(`${x.name}  exit=${x.exit}  ${x.display}`);
  sec('Сторонние драйверы ядра'); for (const x of arr(d.kdrivers)) L.push(`${x.company}\t${x.name}\t${x.start}\t${x.state}\t${x.desc || ''}`);
  sec('Пакеты драйверов'); for (const x of arr(d.drivers?.list)) L.push(`${x.oem}\t${x.orig}\t${x.provider}\t${x.cls}\t${x.ver}\t${date(x.date, false)}`);
  sec('Автозагрузка'); for (const x of arr(d.startup)) L.push(`${x.enabled ? 'вкл ' : 'выкл'}  ${x.name}  ${x.command}`);
  sec('Задачи планировщика'); for (const x of arr(d.tasks)) L.push(`${x.exists ? 'ok     ' : 'MISSING'}  ${x.task}  ${x.exe || ''}`);
  sec('Временные файлы'); for (const x of arr(d.junk)) L.push(`${bytes(x.size).padStart(10)}  ${x.path}`);
  sec('Обновления'); for (const x of arr(d.updates?.hotfixes)) L.push(`${x.id}  ${x.desc}  ${date(x.date, false)}`); for (const x of arr(d.updates?.failures)) L.push(`FAIL ${date(x.time)} ${x.msg}`);
  sec('Электропитание'); L.push(d.power?.scheme || '', `Быстрый запуск: ${d.power?.fastStartup}`, d.power?.sleepStates || '');
  sec('Сеть'); for (const x of arr(d.network)) L.push(`${x.name}  ${x.desc}  ${x.status}  ${x.speed}`);
  sec('PATH'); for (const x of arr(d.path)) L.push(`${x.exists ? '  ok   ' : 'MISSING'}  ${x.scope}  ${x.dir}`);
  const stamp = new Date().toISOString().slice(0, 10);
  const p = await window.api.saveReport(`pc-doctor-report-${stamp}.txt`, L.join('\r\n'));
  if (p) toast('Отчёт сохранён', 'good');
}
