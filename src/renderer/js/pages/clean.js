import { h, card, btn, badge, clear, loader, bytes, date, num, arr, progressBlock, toggle, checkbox, confirm, toast, logConsole, countLabel, ring } from '../ui.js';
import { icon } from '../icons.js';
import { run } from '../run.js';
import { DEVICE_CLASSES } from '../knowledge.js';

let root, ctx, scan = null, scanJob = null, plan = null, running = null;

const STEPS = [
  { id: 'restore', icon: 'restore', title: 'Создать точку восстановления', risk: 'safe', on: true,
    desc: 'Снимок системы перед изменениями — если что-то пойдёт не так, всё можно откатить через «Восстановление системы».' },
  { id: 'ghosts', icon: 'layers', title: 'Удалить отключённые (призрачные) устройства', risk: 'safe', on: true, items: 'ghosts',
    desc: 'Записи об устройствах, которых больше нет: старое железо, когда-то подключённые флешки, наушники. Если устройство подключить снова — Windows установит его заново.' },
  { id: 'drivers', icon: 'box', title: 'Удалить неиспользуемые драйверы', risk: 'care', on: true, items: 'drivers',
    desc: 'Пакеты драйверов в хранилище, которыми не пользуется ни одно устройство. По умолчанию отмечены только устаревшие версии (новая остаётся). Остальные отмечайте, если знаете, что это железо больше не стоит.' },
  { id: 'tasks', icon: 'clock', title: 'Убрать «мёртвые» задачи планировщика', risk: 'safe', on: true, items: 'tasks',
    desc: 'Задачи, которые запускают уже удалённые программы.' },
  { id: 'security', icon: 'shield', title: 'Почистить Центр безопасности', risk: 'safe', on: true, items: 'security',
    desc: 'Записи о давно удалённых антивирусах и файрволах (например, Norton), из-за которых Windows может считать защиту отключённой. Отмечены только те, чьей программы уже нет на диске.' },
  { id: 'path', icon: 'terminal', title: 'Очистить PATH от несуществующих папок', risk: 'safe', on: true, items: 'path',
    desc: 'Убирает из переменной окружения PATH пути к папкам, которых уже нет.' },
  { id: 'temp', icon: 'trash', title: 'Временные файлы', risk: 'safe', on: true, size: 'temp',
    desc: 'Содержимое %TEMP% и C:\\Windows\\Temp старше 2 дней, кэш оптимизации доставки.' },
  { id: 'wu', icon: 'download', title: 'Загруженные файлы обновлений', risk: 'safe', on: false, size: 'wuDownload',
    desc: 'Уже установленные пакеты Windows Update в SoftwareDistribution\\Download. Windows скачает заново, если понадобится.' },
  { id: 'components', icon: 'layers', title: 'Старые компоненты обновлений (WinSxS)', risk: 'safe', on: true, long: '5–15 мин',
    desc: 'DISM /StartComponentCleanup — удаляет заменённые версии системных компонентов.' },
  { id: 'hibernate', icon: 'power', title: 'Выключить гибернацию и быстрый запуск', risk: 'care', on: false, size: 'hiberfil',
    desc: 'Удаляет hiberfil.sys (размером с часть ОЗУ). Быстрый запуск часто мешает драйверам и обновлениям на десктопах. На ноутбуке пропадёт режим гибернации.' },
  { id: 'dumps', icon: 'file', title: 'Удалить дампы памяти', risk: 'care', on: false, size: 'dumps',
    desc: 'Файлы аварийных дампов. Не удаляйте, если ещё разбираетесь с причинами сбоев.' },
  { id: 'recycle', icon: 'trash', title: 'Очистить Корзину', risk: 'care', on: false, size: 'recycle', desc: 'Безвозвратно удаляет файлы из Корзины.' },
  { id: 'dism', icon: 'wrench', title: 'Восстановить образ Windows (DISM RestoreHealth)', risk: 'safe', on: false, long: '10–20 мин',
    desc: 'Проверяет и чинит хранилище системных компонентов. Запускайте при сбоях, синих экранах или ошибках обновлений.' },
  { id: 'sfc', icon: 'shield', title: 'Проверить системные файлы (sfc /scannow)', risk: 'safe', on: false, long: '~10 мин',
    desc: 'Проверяет целостность системных файлов и восстанавливает повреждённые. Лучше после DISM.' },
];
const ORDER = ['restore', 'dism', 'sfc', 'ghosts', 'drivers', 'tasks', 'security', 'path', 'hibernate', 'temp', 'wu', 'dumps', 'recycle', 'components'];

export default {
  id: 'clean', title: 'Очистка', icon: 'broom',
  mount(el, c) { root = el; ctx = c; render(); },
};

function header() {
  return h('div', { class: 'page-h' },
    h('div', null, h('h1', null, 'Очистка'), h('p', null, 'Сначала анализ — ничего не меняется. Потом вы выбираете, что именно чистить.')),
    h('div', { class: 'actions' },
      scan && !running && btn('Анализировать снова', analyze, { iconName: 'refresh' }),
      running && !running.done && btn('Прервать', stop, { iconName: 'stop', kind: 'danger' })));
}

function render() {
  clear(root).append(header());
  if (!ctx.info.admin) {
    root.append(h('div', { class: 'banner tone-warning' }, icon('admin'), h('div', null, h('div', { class: 'b-t' }, 'Для очистки нужны права администратора'), h('div', { class: 'b-d' }, 'Анализ работает и так, но применить изменения можно только от имени администратора.')), btn('Перезапустить от админа', ctx.relaunch, { kind: 'primary', small: true, iconName: 'shield' })));
  }
  if (running) return renderRun();
  if (scanJob) { const pb = progressBlock(); scanJob.pb = pb; root.append(pb.el); return; }
  if (!scan) {
    root.append(card(null, {}, h('div', { class: 'start' },
      h('div', { class: 'start-ic' }, icon('broom')),
      h('h2', null, 'Навести порядок в Windows'),
      h('p', null, 'То, что мы делали вручную после смены железа: призрачные устройства, драйверы от старой платы, мёртвые задачи, остатки антивирусов, PATH, временные файлы, гибернация, DISM и sfc. Перед изменениями создаётся точка восстановления.'),
      btn('Анализировать', analyze, { kind: 'primary', iconName: 'search', cls: 'btn-lg' }))));
    return;
  }
  renderPlan();
}

const SCAN_NAMES = { restore: 'Точки восстановления', ghosts: 'Отключённые устройства', drivers: 'Пакеты драйверов', tasks: 'Задачи планировщика', security: 'Центр безопасности', path: 'PATH', space: 'Временные файлы' };
async function analyze() {
  scanJob = run(ctx, 'clean', 'clean-scan.ps1', [], (m) => { if (m.t === 'progress' && scanJob?.pb) scanJob.pb.set(`${SCAN_NAMES[m.step] || m.step}…`, m.i, m.n); });
  render();
  const r = await scanJob.promise;
  scanJob = null;
  if (r) { scan = r; buildPlan(); }
  render();
}

function buildPlan() {
  plan = { stopIfNoRestore: true, on: {}, sel: {} };
  for (const st of STEPS) plan.on[st.id] = st.on;
  plan.sel.ghosts = new Set(arr(scan.ghosts).map((x) => x.id));
  plan.sel.drivers = new Set(arr(scan.drivers).filter((x) => x.old).map((x) => x.oem));
  plan.sel.tasks = new Set(arr(scan.tasks).map((x) => x.id));
  plan.sel.security = new Set(arr(scan.security).filter((x) => !x.exists).map((x) => x.id));
  plan.sel.path = new Set(arr(scan.path).map((x) => x.id));
  const sp = scan.space || {};
  if (!sp.hiberfil && sp.fastStartup !== 1) plan.on.hibernate = false;
  for (const k of ['ghosts', 'drivers', 'tasks', 'security', 'path']) if (!plan.sel[k].size) plan.on[k] = false;
}

function itemsFor(st) {
  const key = st.items;
  const list = arr(scan[key]);
  switch (key) {
    case 'ghosts': return list.map((x) => ({ id: x.id, label: x.name || x.id, meta: DEVICE_CLASSES[x.cls] || x.cls || '' }));
    case 'drivers': return list.map((x) => ({ id: x.oem, label: `${x.provider} — ${x.orig}`, meta: `${x.cls} · ${x.ver} · ${date(x.date, false)}${x.old ? ' · старая версия' : ''}` }));
    case 'tasks': return list.map((x) => ({ id: x.id, label: x.id, meta: x.exe }));
    case 'security': return list.map((x) => ({ id: x.id, label: x.name, meta: `${{ AntiVirusProduct: 'Антивирус', FirewallProduct: 'Файрвол', AntiSpywareProduct: 'Антишпион' }[x.cls]}${x.exists ? ' · установлен' : ' · программы нет'}` }));
    case 'path': return list.map((x) => ({ id: x.id, label: x.dir, meta: x.scope === 'Machine' ? 'Система' : 'Пользователь' }));
  }
  return [];
}

function estFree() {
  const sp = scan.space || {};
  let t = 0;
  for (const st of STEPS) if (plan.on[st.id] && st.size) t += sp[st.size] || 0;
  return t;
}

function renderPlan() {
  const sp = scan.space || {};
  const selCount = STEPS.filter((s) => plan.on[s.id]).length;
  const totalLabel = h('b');
  const updateTotals = () => { totalLabel.textContent = bytes(estFree()); runBtn.disabled = !ctx.info.admin || !STEPS.some((s) => plan.on[s.id]); };
  const runBtn = btn('Начать очистку', start, { kind: 'primary', iconName: 'play', cls: 'btn-lg' });

  const stepEls = STEPS.map((st) => {
    const items = st.items ? itemsFor(st) : null;
    const el = h('div', { class: `step${plan.on[st.id] ? ' on' : ''}` });
    let extra = null;
    const tag = [];
    if (st.risk === 'care') tag.push(badge('Осторожно', 'warning'));
    if (st.long) tag.push(badge(st.long, 'neutral', 'clock'));
    if (st.size) tag.push(badge(bytes(sp[st.size] || 0), 'accent'));
    if (st.id === 'restore' && scan.restore?.last) tag.push(h('span', { class: 'small dim' }, `последняя: ${date(scan.restore.last)}`));
    if (items) {
      const sel = plan.sel[st.items];
      const countEl = h('span');
      const upd = () => { countEl.textContent = `${sel.size} из ${items.length} выбрано`; };
      upd();
      tag.push(badge(items.length ? countLabel(items.length, 'элемент', 'элемента', 'элементов') : 'нечего чистить', items.length ? 'neutral' : 'good'));
      if (items.length) {
        const box = h('div', { class: 'items', hidden: true });
        const fill = () => clear(box).append(...items.map((it) => h('div', { class: 'item' }, checkbox(sel.has(it.id), (v) => { v ? sel.add(it.id) : sel.delete(it.id); upd(); }, h('span', { class: 'ellipsis', title: it.label }, it.label)), h('span', { class: 'dim ellipsis', style: { maxWidth: '45%' }, title: it.meta }, it.meta))));
        const more = h('span', { class: 'link', onclick: () => { box.hidden = !box.hidden; if (!box.hidden) fill(); more.lastChild.textContent = box.hidden ? 'Показать список' : 'Скрыть список'; } }, icon('chevron-down'), h('span', null, 'Показать список'));
        extra = h('div', { class: 'step-x' }, h('div', { class: 'row', style: { marginBottom: '8px' } }, more, h('span', { class: 'small dim' }, countEl),
          h('span', { class: 'spacer' }), h('span', { class: 'link', onclick: () => { items.forEach((i) => sel.add(i.id)); upd(); if (!box.hidden) fill(); } }, 'Выбрать все'), h('span', { class: 'link', onclick: () => { sel.clear(); upd(); if (!box.hidden) fill(); } }, 'Снять все')), box);
      }
    }
    if (st.id === 'restore') extra = h('div', { class: 'step-x' }, checkbox(plan.stopIfNoRestore, (v) => { plan.stopIfNoRestore = v; }, h('span', { class: 'small' }, 'Не продолжать, если создать точку не получилось')));
    el.append(
      h('div', { class: 'step-ic' }, icon(st.icon)),
      h('div', null, h('div', { class: 'step-t' }, st.title, ...tag), h('div', { class: 'step-d' }, st.desc), extra),
      toggle(plan.on[st.id], (v) => { plan.on[st.id] = v; el.classList.toggle('on', v); updateTotals(); }, { disabled: items && !items.length }));
    return el;
  });

  root.append(
    h('div', { class: 'grid', style: { gridTemplateColumns: 'minmax(0,1fr) 300px', alignItems: 'start' } },
      card(null, { cls: 'pad-0' }, h('div', null, stepEls)),
      h('div', { class: 'stack', style: { position: 'sticky', top: '0' } },
        card('Итого', { iconName: 'sparkle' },
          h('div', { class: 'stack', style: { gap: '10px' } },
            h('div', { class: 'muted small' }, 'Освободится примерно'),
            h('div', { class: 'stat-v' }, totalLabel),
            h('div', { class: 'muted small' }, `Свободно на C: сейчас ${bytes(sp.free)}`),
            h('div', { class: 'muted small' }, `Пакетов драйверов всего: ${num(scan.driversTotal || 0)}, неиспользуемых: ${arr(scan.drivers).length}`),
            runBtn,
            h('p', { class: 'small dim', style: { margin: 0 } }, 'После очистки рекомендуется перезагрузить компьютер.'))))));
  updateTotals();
}

async function start() {
  const steps = ORDER.filter((id) => plan.on[id]);
  if (!steps.length) return;
  const risky = steps.filter((id) => STEPS.find((s) => s.id === id).risk === 'care');
  const ok = await confirm('Начать очистку?', h('div', null,
    h('p', null, `Будет выполнено шагов: ${steps.length}.${steps.includes('dism') || steps.includes('sfc') ? ' DISM и sfc займут 20–30 минут.' : ''}`),
    risky.length ? h('p', null, 'Шаги с пометкой «Осторожно»: ', h('b', null, risky.map((id) => STEPS.find((s) => s.id === id).title).join(', '))) : null,
    !steps.includes('restore') ? h('p', { class: 'c-warning' }, 'Точка восстановления не будет создана.') : null), { ok: 'Начать' });
  if (!ok) return;
  const p = {
    steps, stopIfNoRestore: plan.stopIfNoRestore,
    ghosts: plan.on.ghosts ? [...plan.sel.ghosts] : [], drivers: plan.on.drivers ? [...plan.sel.drivers] : [],
    tasks: plan.on.tasks ? [...plan.sel.tasks] : [], security: plan.on.security ? [...plan.sel.security] : [], path: plan.on.path ? [...plan.sel.path] : [],
  };
  const file = await window.api.writeTemp('clean-plan.json', JSON.stringify(p));
  const con = logConsole();
  running = { steps, state: Object.fromEntries(steps.map((s) => [s, { st: 'pending' }])), con, done: false, result: null, started: Date.now() };
  running.job = run(ctx, 'clean', 'clean.ps1', ['-Plan', file], (m) => {
    if (m.t === 'step') { running.state[m.id] = { st: m.state, info: m.info }; if (m.state === 'running') con.add(`── ${STEPS.find((s) => s.id === m.id)?.title || m.id}`, 'hit'); updateRun(); }
    else if (m.t === 'log') con.add(m.line, m.level);
  });
  render();
  const r = await running.job.promise;
  running.done = true; running.result = r;
  if (r?.ok) toast('Очистка завершена', 'good');
  else if (r?.error === 'restore') toast('Не удалось создать точку восстановления — очистка остановлена', 'critical', 7000);
  render();
}

async function stop() {
  const ok = await confirm('Прервать очистку?', 'Текущий шаг будет остановлен. Уже сделанные изменения сохранятся.', { ok: 'Прервать', danger: true });
  if (ok && running?.job) running.job.cancel();
}

let runListEl = null;
function renderRun() {
  const r = running;
  runListEl = h('div');
  const left = card(r.done ? 'Готово' : 'Выполняется', { iconName: r.done ? 'check-circle' : 'broom' }, runListEl);
  const right = card('Журнал', { iconName: 'terminal', actions: btn('Сохранить', async () => { const p = await window.api.saveReport(`clean-log-${new Date().toISOString().slice(0, 10)}.txt`, r.con.text()); if (p) toast('Журнал сохранён', 'good'); }, { small: true, kind: 'ghost', iconName: 'download' }) }, r.con.el);
  if (r.done) {
    const res = r.result;
    const freed = res?.freed || 0;
    root.append(card(null, { cls: 'hero' },
      ring(1, { size: 110, stroke: 10, tone: res?.ok ? 'good' : 'warning', label: res?.ok ? '✓' : '!' }),
      h('div', { class: 'hero-body' },
        h('h2', null, res?.ok ? 'Очистка завершена' : res ? 'Очистка остановлена' : 'Очистка прервана'),
        h('p', { class: 'verdict-sub' }, `Освобождено на C: ${bytes(Math.max(0, freed))}. Рекомендуется перезагрузить компьютер.`),
        h('div', { class: 'row' }, btn('Новый анализ', () => { running = null; scan = null; analyze(); }, { kind: 'primary', iconName: 'search' }), btn('Восстановление системы', () => window.api.sys('restore'), { iconName: 'restore', kind: 'ghost' })))));
    root.append(h('div', { class: 'section-gap' }));
  }
  root.append(h('div', { class: 'grid', style: { gridTemplateColumns: '380px minmax(0,1fr)', alignItems: 'start' } }, left, right));
  updateRun();
  requestAnimationFrame(() => { r.con.el.scrollTop = r.con.el.scrollHeight; });
}

function updateRun() {
  if (!runListEl || !running) return;
  clear(runListEl).append(...running.steps.map((id) => {
    const st = running.state[id] || {};
    const s = STEPS.find((x) => x.id === id);
    const stIc = st.st === 'running' ? h('div', { class: 'spinner sm' })
      : st.st === 'done' ? h('span', { class: 'c-good' }, icon('check-circle'))
      : st.st === 'error' ? h('span', { class: 'c-critical' }, icon('x-circle'))
      : st.st === 'warn' ? h('span', { class: 'c-warning' }, icon('alert'))
      : running.done ? h('span', { class: 'dim' }, icon('x')) : h('div', { class: 'pending' });
    return h('div', { class: 'run-step' }, h('div', { class: 'run-st' }, stIc), h('div', { style: { fontSize: '13px', fontWeight: st.st === 'running' ? 600 : 400 } }, s?.title || id),
      st.info && h('div', { class: 'run-info', title: st.info }, String(st.info).slice(0, 24)));
  }));
}
