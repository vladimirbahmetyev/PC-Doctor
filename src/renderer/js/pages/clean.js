import { T, plural, LOCALE } from '../i18n.js';
import { h, card, btn, badge, clear, loader, bytes, date, num, arr, progressBlock, toggle, checkbox, confirm, toast, logConsole, countLabel, ring } from '../ui.js';
import { icon } from '../icons.js';
import { run } from '../run.js';
import { DEVICE_CLASSES } from '../knowledge.js';

let root, ctx, scan = null, scanJob = null, plan = null, running = null;

const STEPS = [
  { id: 'restore', icon: 'restore', title: T('Создать точку восстановления', 'Create a restore point'), risk: 'safe', on: true,
    desc: T('Снимок системы перед изменениями — если что-то пойдёт не так, всё можно откатить через «Восстановление системы».', 'A system snapshot before the changes: if something goes wrong, roll back with System Restore.') },
  { id: 'ghosts', icon: 'layers', title: T('Удалить отключённые (призрачные) устройства', 'Remove disconnected (ghost) devices'), risk: 'safe', on: true, items: 'ghosts',
    desc: T('Устройства, драйверы которых установлены, но сами они сейчас не подключены: старое железо, когда-то подключённые флешки, наушники. Если устройство подключить снова — Windows установит его заново.', 'Devices whose drivers are installed but that are not connected now: old hardware, USB drives and headphones connected once. Plug a device in again and Windows reinstalls it.') },
  { id: 'drivers', icon: 'box', title: T('Удалить неиспользуемые драйверы', 'Remove unused drivers'), risk: 'care', on: true, items: 'drivers',
    desc: T('Пакеты драйверов в хранилище, которыми не пользуется ни одно устройство. По умолчанию отмечены только устаревшие версии (новая остаётся). Остальные отмечайте, если знаете, что это железо больше не стоит.', 'Driver packages in the store that no device uses. Only outdated versions are ticked by default (the newest stays). Tick others only if you know that hardware is gone.') },
  { id: 'tasks', icon: 'clock', title: T('Убрать «мёртвые» задачи планировщика', 'Remove dead scheduled tasks'), risk: 'safe', on: true, items: 'tasks',
    desc: T('Задачи, которые запускают уже удалённые программы.', 'Tasks that start programs that were removed.') },
  { id: 'security', icon: 'shield', title: T('Почистить Центр безопасности', 'Clean up Windows Security'), risk: 'safe', on: true, items: 'security',
    desc: T('Записи о давно удалённых антивирусах и файрволах (например, Norton), из-за которых Windows может считать защиту отключённой. Отмечены только те, чьей программы уже нет на диске.', 'Entries of long-removed antivirus and firewall products (Norton, for example) that can make Windows think protection is off. Only those whose program is gone are ticked.') },
  { id: 'path', icon: 'terminal', title: T('Очистить PATH от несуществующих папок', 'Remove missing folders from PATH'), risk: 'safe', on: true, items: 'path',
    desc: T('Убирает из переменной окружения PATH пути к папкам, которых уже нет.', 'Removes paths to folders that no longer exist from the PATH variable.') },
  { id: 'temp', icon: 'trash', title: T('Временные файлы', 'Temporary files'), risk: 'safe', on: true, size: 'temp',
    desc: T('Содержимое %TEMP% и C:\\Windows\\Temp старше 2 дней, кэш оптимизации доставки.', 'Files in %TEMP% and C:\\Windows\\Temp older than 2 days, the Delivery Optimization cache.') },
  { id: 'wu', icon: 'download', title: T('Загруженные файлы обновлений', 'Downloaded update files'), risk: 'safe', on: false, size: 'wuDownload',
    desc: T('Уже установленные пакеты Windows Update в SoftwareDistribution\\Download. Windows скачает заново, если понадобится.', 'Already installed Windows Update packages in SoftwareDistribution\\Download. Windows downloads them again if needed.') },
  { id: 'components', icon: 'layers', title: T('Старые компоненты обновлений (WinSxS)', 'Old update components (WinSxS)'), risk: 'safe', on: true, long: T('5–15 мин', '5–15 min'),
    desc: T('DISM /StartComponentCleanup — удаляет заменённые версии системных компонентов.', 'DISM /StartComponentCleanup: removes superseded versions of system components.') },
  { id: 'hibernate', icon: 'power', title: T('Выключить гибернацию и быстрый запуск', 'Turn off hibernation and Fast Startup'), risk: 'care', on: false, size: 'hiberfil',
    desc: T('Удаляет hiberfil.sys (размером с часть ОЗУ). Быстрый запуск часто мешает драйверам и обновлениям на десктопах. На ноутбуке пропадёт режим гибернации.', 'Deletes hiberfil.sys (a fraction of RAM in size). Fast Startup often gets in the way of drivers and updates on desktops. A laptop loses hibernation.') },
  { id: 'dumps', icon: 'file', title: T('Удалить дампы памяти', 'Delete memory dumps'), risk: 'care', on: false, size: 'dumps',
    desc: T('Файлы аварийных дампов. Не удаляйте, если ещё разбираетесь с причинами сбоев.', 'Crash dump files. Keep them while you are still investigating crashes.') },
  { id: 'recycle', icon: 'trash', title: T('Очистить Корзину', 'Empty the Recycle Bin'), risk: 'care', on: false, size: 'recycle', desc: T('Безвозвратно удаляет файлы из Корзины.', 'Permanently deletes the files in the Recycle Bin.') },
  { id: 'dism', icon: 'wrench', title: T('Восстановить образ Windows (DISM RestoreHealth)', 'Repair the Windows image (DISM RestoreHealth)'), risk: 'safe', on: false, long: T('10–20 мин', '10–20 min'),
    desc: T('Проверяет и чинит хранилище системных компонентов. Запускайте при сбоях, синих экранах или ошибках обновлений.', 'Checks and repairs the component store. Run it after crashes, blue screens or update errors.') },
  { id: 'sfc', icon: 'shield', title: T('Проверить системные файлы (sfc /scannow)', 'Check system files (sfc /scannow)'), risk: 'safe', on: false, long: T('~10 мин', '~10 min'),
    desc: T('Проверяет целостность системных файлов и восстанавливает повреждённые. Лучше после DISM.', 'Verifies system files and repairs damaged ones. Best after DISM.') },
];
const ORDER = ['restore', 'dism', 'sfc', 'ghosts', 'drivers', 'tasks', 'security', 'path', 'hibernate', 'temp', 'wu', 'dumps', 'recycle', 'components'];

export default {
  id: 'clean', title: T('Очистка', 'Cleanup'), icon: 'broom',
  mount(el, c) { root = el; ctx = c; render(); },
};

function header() {
  return h('div', { class: 'page-h' },
    h('div', null, h('h1', null, T('Очистка', 'Cleanup')), h('p', null, T('Сначала анализ — ничего не меняется. Потом вы выбираете, что именно чистить.', 'Analysis first, which changes nothing. Then you pick what to clean.'))),
    h('div', { class: 'actions' },
      scan && !running && btn(T('Анализировать снова', 'Analyze again'), analyze, { iconName: 'refresh' }),
      running && !running.done && btn(T('Прервать', 'Stop'), stop, { iconName: 'stop', kind: 'danger' })));
}

function render() {
  clear(root).append(header());
  if (!ctx.info.admin) {
    root.append(h('div', { class: 'banner tone-warning' }, icon('admin'), h('div', null, h('div', { class: 'b-t' }, T('Для очистки нужны права администратора', 'Cleanup needs administrator rights')), h('div', { class: 'b-d' }, T('Анализ работает и так, но применить изменения можно только от имени администратора.', 'The analysis works without them, but changes can only be applied as administrator.'))), btn(T('Перезапустить от админа', 'Restart as admin'), ctx.relaunch, { kind: 'primary', small: true, iconName: 'shield' })));
  }
  if (running) return renderRun();
  if (scanJob) { const pb = progressBlock(); scanJob.pb = pb; root.append(pb.el); return; }
  if (!scan) {
    root.append(card(null, {}, h('div', { class: 'start' },
      h('div', { class: 'start-ic' }, icon('broom')),
      h('h2', null, T('Навести порядок в Windows', 'Tidy up Windows')),
      h('p', null, T('То, что обычно делают вручную после смены железа: призрачные устройства, драйверы от старой платы, мёртвые задачи, остатки антивирусов, PATH, временные файлы, гибернация, DISM и sfc. Перед изменениями создаётся точка восстановления.', 'What is usually done by hand after a hardware change: ghost devices, drivers of the old board, dead tasks, antivirus leftovers, PATH, temp files, hibernation, DISM and sfc. A restore point is created before any change.')),
      btn(T('Анализировать', 'Analyze'), analyze, { kind: 'primary', iconName: 'search', cls: 'btn-lg' }))));
    return;
  }
  renderPlan();
}

const SCAN_NAMES = { restore: T('Точки восстановления', 'Restore points'), ghosts: T('Отключённые устройства', 'Disconnected devices'), drivers: T('Пакеты драйверов', 'Driver packages'), tasks: T('Задачи планировщика', 'Scheduled tasks'), security: T('Центр безопасности', 'Windows Security'), path: 'PATH', space: T('Временные файлы', 'Temporary files') };
async function analyze() {
  scanJob = run(ctx, 'clean', 'clean-scan.ps1', [], (m) => { if (m.t === 'progress' && scanJob?.pb) scanJob.pb.set(`${SCAN_NAMES[m.step] || m.step}…`, m.i, m.n); });
  render();
  const r = await scanJob.promise;
  scanJob = null;
  if (r) {
    scan = r; buildPlan();
    window.api.notify({ title: T('Анализ завершён', 'Analysis finished'), body: T('Выберите, что очистить', 'Pick what to clean up'), page: 'clean' });
  }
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
    case 'drivers': return list.map((x) => ({ id: x.oem, label: `${x.provider} — ${x.orig}`, meta: `${x.cls} · ${x.ver} · ${date(x.date, false)}${x.old ? T(' · старая версия', ' · old version') : ''}` }));
    case 'tasks': return list.map((x) => ({ id: x.id, label: x.id, meta: x.exe }));
    case 'security': return list.map((x) => ({ id: x.id, label: x.name, meta: `${{ AntiVirusProduct: T('Антивирус', 'Antivirus'), FirewallProduct: T('Файрвол', 'Firewall'), AntiSpywareProduct: T('Антишпион', 'Antispyware') }[x.cls]}${x.exists ? T(' · установлен', ' · installed') : T(' · программы нет', ' · program is gone')}` }));
    case 'path': return list.map((x) => ({ id: x.id, label: x.dir, meta: x.scope === 'Machine' ? T('Система', 'System') : T('Пользователь', 'User') }));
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
  const runBtn = btn(T('Начать очистку', 'Start cleanup'), start, { kind: 'primary', iconName: 'play', cls: 'btn-lg' });

  const stepEls = STEPS.map((st) => {
    const items = st.items ? itemsFor(st) : null;
    const el = h('div', { class: `step${plan.on[st.id] ? ' on' : ''}` });
    let extra = null;
    const tag = [];
    if (st.risk === 'care') tag.push(badge(T('Осторожно', 'Caution'), 'warning'));
    if (st.long) tag.push(badge(st.long, 'neutral', 'clock'));
    if (st.size) tag.push(badge(bytes(sp[st.size] || 0), 'accent'));
    if (st.id === 'restore' && scan.restore?.last) tag.push(h('span', { class: 'small dim' }, `${T('последняя', 'last')}: ${date(scan.restore.last)}`));
    if (items) {
      const sel = plan.sel[st.items];
      const countEl = h('span');
      const upd = () => { countEl.textContent = T(`${sel.size} из ${items.length} выбрано`, `${sel.size} of ${items.length} selected`); };
      upd();
      tag.push(badge(items.length ? countLabel(items.length, ['элемент', 'элемента', 'элементов'], ['item', 'items']) : T('нечего чистить', 'nothing to clean'), items.length ? 'neutral' : 'good'));
      if (items.length) {
        const box = h('div', { class: 'items', hidden: true });
        const fill = () => clear(box).append(...items.map((it) => h('div', { class: 'item' }, checkbox(sel.has(it.id), (v) => { v ? sel.add(it.id) : sel.delete(it.id); upd(); }, h('span', { class: 'ellipsis', title: it.label }, it.label)), h('span', { class: 'dim ellipsis', style: { maxWidth: '45%' }, title: it.meta }, it.meta))));
        const more = h('span', { class: 'link', onclick: () => { box.hidden = !box.hidden; if (!box.hidden) fill(); more.lastChild.textContent = box.hidden ? T('Показать список', 'Show list') : T('Скрыть список', 'Hide list'); } }, icon('chevron-down'), h('span', null, T('Показать список', 'Show list')));
        extra = h('div', { class: 'step-x' }, h('div', { class: 'row', style: { marginBottom: '8px' } }, more, h('span', { class: 'small dim' }, countEl),
          h('span', { class: 'spacer' }), h('span', { class: 'link', onclick: () => { items.forEach((i) => sel.add(i.id)); upd(); if (!box.hidden) fill(); } }, T('Выбрать все', 'Select all')), h('span', { class: 'link', onclick: () => { sel.clear(); upd(); if (!box.hidden) fill(); } }, T('Снять все', 'Clear all'))), box);
      }
    }
    if (st.id === 'restore') extra = h('div', { class: 'step-x' }, checkbox(plan.stopIfNoRestore, (v) => { plan.stopIfNoRestore = v; }, h('span', { class: 'small' }, T('Не продолжать, если создать точку не получилось', 'Stop if the restore point could not be created'))));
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
        card(T('Итого', 'Summary'), { iconName: 'sparkle' },
          h('div', { class: 'stack', style: { gap: '10px' } },
            h('div', { class: 'muted small' }, T('Освободится примерно', 'About this much will be freed')),
            h('div', { class: 'stat-v' }, totalLabel),
            h('div', { class: 'muted small' }, T(`Свободно на C: сейчас ${bytes(sp.free)}`, `Free on C: now ${bytes(sp.free)}`)),
            h('div', { class: 'muted small' }, T(`Пакетов драйверов всего: ${num(scan.driversTotal || 0)}, неиспользуемых: ${arr(scan.drivers).length}`, `Driver packages: ${num(scan.driversTotal || 0)}, unused: ${arr(scan.drivers).length}`)),
            runBtn,
            h('p', { class: 'small dim', style: { margin: 0 } }, T('После очистки рекомендуется перезагрузить компьютер.', 'Restart the PC after the cleanup.')))))));
  updateTotals();
}

async function start() {
  const steps = ORDER.filter((id) => plan.on[id]);
  if (!steps.length) return;
  const risky = steps.filter((id) => STEPS.find((s) => s.id === id).risk === 'care');
  const ok = await confirm(T('Начать очистку?', 'Start the cleanup?'), h('div', null,
    h('p', null, T(`Будет выполнено шагов: ${steps.length}.`, `Steps to run: ${steps.length}.`) + (steps.includes('dism') || steps.includes('sfc') ? T(' DISM и sfc займут 20–30 минут.', ' DISM and sfc take 20–30 minutes.') : '')),
    risky.length ? h('p', null, T('Шаги с пометкой «Осторожно»: ', 'Steps marked Caution: '), h('b', null, risky.map((id) => STEPS.find((s) => s.id === id).title).join(', '))) : null,
    !steps.includes('restore') ? h('p', { class: 'c-warning' }, T('Точка восстановления не будет создана.', 'No restore point will be created.')) : null), { ok: T('Начать', 'Start') });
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
  if (r?.ok) {
    toast(T('Очистка завершена', 'Cleanup finished'), 'good');
    window.api.notify({ title: T('Очистка завершена', 'Cleanup finished'), body: T(`Освобождено на C: ${bytes(Math.max(0, r.freed || 0))}`, `Freed on C: ${bytes(Math.max(0, r.freed || 0))}`), page: 'clean' });
  } else if (r) window.api.notify({ title: T('Очистка остановлена', 'Cleanup stopped'), body: T('Подробности — в журнале очистки', 'See the cleanup log'), page: 'clean', warn: true });
  if (r?.error === 'restore') toast(T('Не удалось создать точку восстановления — очистка остановлена', 'Could not create a restore point; the cleanup stopped'), 'critical', 7000);
  render();
}

async function stop() {
  const ok = await confirm(T('Прервать очистку?', 'Stop the cleanup?'), T('Текущий шаг будет остановлен. Уже сделанные изменения сохранятся.', 'The current step stops. Changes already made stay.'), { ok: T('Прервать', 'Stop'), danger: true });
  if (ok && running?.job) running.job.cancel();
}

let runListEl = null;
function renderRun() {
  const r = running;
  runListEl = h('div');
  const left = card(r.done ? T('Готово', 'Done') : T('Выполняется', 'Running'), { iconName: r.done ? 'check-circle' : 'broom' }, runListEl);
  const right = card(T('Журнал', 'Log'), { iconName: 'terminal', actions: btn(T('Сохранить', 'Save'), async () => { const p = await window.api.saveReport(`clean-log-${new Date().toISOString().slice(0, 10)}.txt`, r.con.text()); if (p) toast(T('Журнал сохранён', 'Log saved'), 'good'); }, { small: true, kind: 'ghost', iconName: 'download' }) }, r.con.el);
  if (r.done) {
    const res = r.result;
    const freed = res?.freed || 0;
    root.append(card(null, { cls: 'hero' },
      ring(1, { size: 110, stroke: 10, tone: res?.ok ? 'good' : 'warning', label: res?.ok ? '✓' : '!' }),
      h('div', { class: 'hero-body' },
        h('h2', null, res?.ok ? T('Очистка завершена', 'Cleanup finished') : res ? T('Очистка остановлена', 'Cleanup stopped') : T('Очистка прервана', 'Cleanup cancelled')),
        h('p', { class: 'verdict-sub' }, T(`Освобождено на C: ${bytes(Math.max(0, freed))}. Рекомендуется перезагрузить компьютер.`, `Freed on C: ${bytes(Math.max(0, freed))}. Restart the PC.`)),
        h('div', { class: 'row' }, btn(T('Новый анализ', 'New analysis'), () => { running = null; scan = null; analyze(); }, { kind: 'primary', iconName: 'search' }), btn(T('Восстановление системы', 'System Restore'), () => window.api.sys('restore'), { iconName: 'restore', kind: 'ghost' })))));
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
