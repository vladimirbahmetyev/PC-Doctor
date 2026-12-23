import { T, plural, LOCALE } from '../i18n.js';
import { h, s, card, btn, badge, table, clear, loader, date, num, arr, modal, tip, esc, logConsole, toast, countLabel, clean, bytes } from '../ui.js';
import { icon } from '../icons.js';
import { run } from '../run.js';
import { bugcheck, LIVE_FOLDERS } from '../knowledge.js';
import { groupCrashes, isManual, setManual } from '../crashes.js';
import { CHANGE, BEFORE_DAYS, groupChanges, before, lastSeries, isGpuCode } from '../changes.js';

let root, ctx, data = null, loading = false, changes = [];

export default {
  id: 'incidents', title: T('Сбои и зависания', 'Crashes'), icon: 'bolt',
  mount(el, c) { root = el; ctx = c; load(); },
};

async function load() {
  loading = true;
  clear(root).append(header(), loader(T('Ищу аварийные выключения, синие экраны и дампы…', 'Looking for unexpected shutdowns, blue screens and dumps…')));
  data = await run(ctx, 'incidents', 'incidents.ps1').promise;
  loading = false;
  changes = groupChanges(data?.changes);
  if (data) {
    const n = buildIncidents(data).filter((x) => !x.manual).length;
    window.api.notify({ title: T('Сбои проверены', 'Crash check finished'), page: 'incidents', body: n ? T(`За 90 дней: ${n}`, `In 90 days: ${n}`) : T('За 90 дней сбоев не было', 'No crashes in 90 days') });
  }
  render();
}

function header() {
  return h('div', { class: 'page-h' },
    h('div', null, h('h1', null, T('Сбои и зависания', 'Crashes and freezes')), h('p', null, T('Аварийные выключения, синие экраны и зависания видеодрайвера за 90 дней — с объяснением и тем, что им предшествовало.', 'Unexpected shutdowns, blue screens and GPU driver hangs for 90 days, explained, with what happened before them.'))),
    h('div', { class: 'actions' }, btn(T('Что было перед последней перезагрузкой', 'Before the last restart'), () => showTimeline(null, T('Последняя загрузка', 'Last boot')), { iconName: 'clock' }), btn(T('Обновить', 'Refresh'), load, { iconName: 'refresh', disabled: loading })));
}

// merge events of one crash (41 + 6008 + 1001 within a few minutes) into one incident
function buildIncidents(d) {
  const out = groupCrashes(d.events);
  for (const inc of out) {
    const kp = inc.events.find((e) => e.kind === 'kp41');
    const un = inc.events.find((e) => e.kind === 'unexpected');
    inc.downAt = un?.downAt ? clean(un.downAt) : null;
    inc.powerButton = kp?.powerButton;
    inc.sleep = kp?.sleep;
    inc.manual = inc.kind === 'hard' && isManual(ctx, inc.ts);
  }
  // live kernel dumps (GPU hangs without reboot)
  for (const dm of arr(d.dumps).filter((x) => x.kind === 'live')) {
    const folder = dm.path.split('\\').at(-2);
    out.push({ ts: new Date(dm.time).getTime(), time: dm.time, kind: 'live', code: dm.code, folder, dump: dm, events: [] });
  }
  for (const inc of out) if (inc.kind !== 'live') inc.dump = arr(d.dumps).find((x) => x.kind !== 'live' && Math.abs(new Date(x.time) - inc.ts) < 15 * 60 * 1000);
  return out.sort((a, b) => b.ts - a.ts);
}

const KIND = {
  bsod: { label: T('Синий экран', 'Blue screen'), tone: 'critical', icon: 'x-circle' },
  hard: { label: T('Аварийное выключение', 'Unexpected shutdown'), tone: 'serious', icon: 'power' },
  live: { label: T('Зависание драйвера', 'Driver hang'), tone: 'warning', icon: 'alert' },
};

function render() {
  clear(root).append(header());
  if (!data) return;
  const incs = buildIncidents(data);
  if (!data.isAdmin) {
    root.append(h('div', { class: 'banner tone-warning' }, icon('admin'), h('div', null, h('div', { class: 'b-t' }, T('Коды ошибок из дампов не видны', 'Stop codes from dumps are hidden')), h('div', { class: 'b-d' }, T('Чтение дампов памяти и разбор через WinDbg требуют прав администратора.', 'Reading memory dumps and WinDbg analysis need administrator rights.'))), btn(T('Перезапустить от админа', 'Restart as admin'), ctx.relaunch, { kind: 'primary', small: true, iconName: 'shield' })));
  }
  const n = (k) => incs.filter((x) => x.kind === k && !x.manual).length;
  root.append(h('div', { class: 'grid g-4', style: { marginBottom: '16px' } },
    statTile(T('Синие экраны', 'Blue screens'), n('bsod'), 'critical'), statTile(T('Аварийные выключения', 'Unexpected shutdowns'), n('hard'), 'serious'),
    statTile(T('Зависания видео/драйверов', 'GPU and driver hangs'), n('live'), 'warning'), statTile(T('Зависания программ (30 д)', 'App hangs (30 d)'), arr(data.hangs).length, 'neutral')));

  root.append(card(T('Хронология за 90 дней', 'Last 90 days'), { iconName: 'clock', sub: T('Сверху сбои, под ними — что менялось на компьютере. Наведите на день для подробностей.', 'Crashes on top, changes on this PC below. Hover over a day for details.') }, strip(incs)));
  const cause = changesCard(incs);
  if (cause) root.append(h('div', { class: 'section-gap' }), cause);
  root.append(h('div', { class: 'section-gap' }));

  if (!incs.length) root.append(card(null, {}, h('div', { class: 'empty' }, h('div', { class: 'empty-ic' }, icon('check-circle')), h('p', null, T('За 90 дней не было ни аварийных выключений, ни синих экранов. Отлично!', 'No unexpected shutdowns or blue screens in 90 days.')))));
  else root.append(card(T('Инциденты', 'Incidents'), { iconName: 'bolt', cls: 'pad-0' }, h('div', null, incs.map(incRow))));

  if (arr(data.whea).length) {
    root.append(h('div', { class: 'section-gap' }), card(T('Аппаратные ошибки (WHEA)', 'Hardware errors (WHEA)'), { iconName: 'cpu', sub: T('Сообщения процессора/памяти/PCIe о сбоях', 'Error reports from the CPU, memory or PCIe') },
      table([{ label: T('Время', 'Time'), render: (r) => date(r.time), cls: 'nowrap' }, { label: 'ID', key: 'id' }, { label: T('Уровень', 'Level'), key: 'level' }, { label: T('Сообщение', 'Message'), key: 'msg' }], arr(data.whea))));
  }
  root.append(h('div', { class: 'section-gap' }), card(T('Файлы дампов', 'Dump files'), { iconName: 'file', sub: T('Minidump, LiveKernelReports и MEMORY.DMP', 'Minidump, LiveKernelReports and MEMORY.DMP') },
    table([
      { label: T('Дата', 'Date'), render: (r) => date(r.time), cls: 'nowrap' },
      { label: T('Тип', 'Type'), render: (r) => badge({ mini: T('Мини-дамп', 'Minidump'), live: 'Live', full: T('Полный', 'Full') }[r.kind], 'neutral') },
      { label: T('Код', 'Code'), render: (r) => (r.code ? h('div', null, h('b', { class: 'mono' }, r.code), h('div', { class: 'small dim' }, bugcheck(r.code).name)) : h('span', { class: 'dim small' }, r.note || '—')) },
      { label: T('Файл', 'File'), render: (r) => h('span', { class: 'mono small' }, r.path) },
      { label: T('Размер', 'Size'), render: (r) => `${num(r.mb, 1)} ${T('МБ', 'MB')}`, cls: 'num' },
      { label: '', cls: 'act', render: (r) => h('div', { class: 'row' }, btn('WinDbg', () => analyze(r), { small: true, iconName: 'bug', disabled: !data.isAdmin }), h('button', { class: 'icon-btn', title: T('Показать в папке', 'Show in folder'), onclick: () => window.api.reveal(r.path) }, icon('folder-open'))) },
    ], arr(data.dumps), { empty: T('Дампов нет', 'No dumps') })));
}

function statTile(label, v, tone) {
  return h('section', { class: 'card stat' }, h('div', { class: 'stat-top' }, label), h('div', { class: `stat-v ${v && tone !== 'neutral' ? 'c-' + tone : ''}` }, num(v)));
}

function incRow(inc) {
  const k = KIND[inc.kind];
  const bc = inc.code ? bugcheck(inc.code) : null;
  let title = k.label, desc;
  if (inc.kind === 'live') { title = LIVE_FOLDERS[inc.folder] || T(`Зависание (${inc.folder})`, `Hang (${inc.folder})`); desc = bc ? `${bc.code} ${bc.name}. ${bc.text}` : T('Windows сохранила «живой» дамп без перезагрузки. Код виден с правами администратора.', 'Windows saved a live dump without restarting. The code needs administrator rights.'); }
  else if (bc) desc = `${bc.code} ${bc.name}. ${bc.text}`;
  else desc = bugcheck('0x0').text;
  const d = new Date(inc.time);
  return h('div', { class: `inc${inc.manual ? ' manual' : ''}` },
    h('div', { class: 'inc-date' }, h('b', null, d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })), d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })),
    h('div', null,
      h('div', { class: 'inc-t' }, h('span', { class: `c-${k.tone}` }, icon(k.icon)), title, bc && badge(bc.code, k.tone),
        inc.powerButton ? badge(T('нажата кнопка питания', 'power button pressed'), 'neutral') : null, inc.sleep ? badge(T('во время сна', 'during sleep'), 'neutral') : null,
        inc.manual ? badge(T('выключили вручную', 'turned off on purpose'), 'neutral') : null),
      h('div', { class: 'inc-d' }, desc),
      inc.downAt && h('div', { class: 'inc-d dim' }, T(`Система перестала отвечать примерно в ${inc.downAt}`, `The system stopped responding at about ${inc.downAt}`)),
      inc.manual && h('div', { class: 'inc-d dim' }, T('Не учитывается в оценке и счётчиках.', 'Not counted in the score or the counters.'))),
    h('div', { class: 'row' },
      inc.dump && data.isAdmin && btn('WinDbg', () => analyze(inc.dump), { small: true, iconName: 'bug' }),
      btn(T('Что было до', 'What happened before'), () => showTimeline(inc.time, title), { small: true, iconName: 'clock' }),
      inc.kind === 'hard' && (inc.manual
        ? btn(T('Вернуть', 'Undo'), () => { setManual(ctx, inc, false); render(); }, { small: true, kind: 'ghost', iconName: 'restore' })
        : btn(T('Это я выключил ПК', 'I turned it off'), () => { setManual(ctx, inc, true); render(); }, { small: true, kind: 'ghost', iconName: 'power', title: T('Например, удержали кнопку питания или выдернули шнур. Сбой перестанет учитываться в оценке.', 'For example, you held the power button or pulled the plug. It stops counting in the score.') }))));
}


function strip(incs) {
  const LANES = Object.keys(CHANGE), laneY = 62, laneH = 11;
  const W = 1000, H = 86 + LANES.length * laneH + 6, days = 90, top = 6, cell = (W - 10) / days;
  const now = new Date(); now.setHours(23, 59, 59, 999);
  const tones = { bsod: '#dc3c3d', hard: '#f18a59', live: '#fbb315', manual: '#6b6f78' };
  const svg = s('svg', { class: 'strip', viewBox: `0 0 ${W} ${H}`, style: `height:${H}px` });
  const byDay = {};
  for (const i of incs) { const di = Math.floor((now - i.ts) / 864e5); if (di < days) (byDay[di] ||= []).push(i); }
  const chDay = {};
  for (const c of changes) { const di = Math.floor((now - c.ts) / 864e5); if (di < days) (chDay[di] ||= []).push(c); }
  for (let d = 0; d < days; d++) {
    const x = W - 5 - (d + 1) * cell;
    const list = byDay[d] || [];
    const g = s('g');
    g.append(s('rect', { class: 'day', x: x + 1, y: top, width: cell - 2, height: 48, rx: 3 }));
    list.slice(0, 4).forEach((inc, j) => g.append(s('rect', { x: x + 1, y: top + 48 - (j + 1) * 12 + 1, width: cell - 2, height: 10, rx: 2.5, fill: tones[inc.manual ? 'manual' : inc.kind] })));
    const chs = chDay[d] || [];
    LANES.forEach((k, j) => { if (chs.some((c) => c.kind === k)) g.append(s('rect', { x: x + 1, y: laneY + j * laneH, width: cell - 2, height: 7, rx: 2, fill: CHANGE[k].color })); });
    g.append(s('rect', { x, y: top, width: cell, height: laneY + LANES.length * laneH - top, fill: 'transparent' })); // вся колонка ловит мышь
    const day = new Date(now - d * 864e5);
    g.addEventListener('mousemove', (e) => tip(e, `<b>${esc(day.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' }))}</b><div class="tt-sub">${list.length ? list.map((i) => esc((i.manual ? T('Выключен вручную', 'Turned off on purpose') : KIND[i.kind].label) + (i.code ? ' ' + i.code : '') + ' · ' + new Date(i.time).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }))).join('<br>') : T('Без происшествий', 'No incidents')}</div>${chs.length ? `<div class="tt-sub" style="margin-top:6px">${chs.map((c) => `<span style="color:${CHANGE[c.kind].color}">■</span> ${esc(c.title)}`).join('<br>')}</div>` : ''}`));
    g.addEventListener('mouseleave', (e) => tip(e, null));
    svg.append(g);
    if (day.getDate() === 1 || d === days - 1) svg.append(s('text', { class: 'ax', x: x + 1, y: H - 6 }, day.toLocaleDateString(LOCALE, { month: 'short' })));
  }
  const legend = [...Object.entries(KIND).map(([k, v]) => [k, v.label]), ['manual', T('Выключен вручную', 'Turned off on purpose')], ...Object.entries(CHANGE).map(([k, v]) => [k, v.label])];
  for (const k of LANES) tones[k] = CHANGE[k].color;
  return h('div', null, svg, h('div', { class: 'legend' }, legend.map(([k, label]) => h('span', null, h('i', { style: { background: tones[k] } }), label))));
}

// ---------- what changed before the crashes ----------
function changeRow(c, ts) {
  const day = (t) => new Date(t).setHours(0, 0, 0, 0);
  const n = ts ? Math.round((day(ts) - day(c.ts)) / 864e5) : null;
  const when = n === null ? '' : n === 0 ? T('в тот же день', 'the same day') : T(`за ${n} ${plural(n, ['день', 'дня', 'дней'], ['', ''])} до сбоя`, `${n} ${plural(n, ['', '', ''], ['day', 'days'])} before the crash`);
  return h('div', { class: 'chg' },
    h('span', { class: 'chg-ic', style: { color: CHANGE[c.kind].color }, title: CHANGE[c.kind].label }, icon(CHANGE[c.kind].icon)),
    h('div', { style: { minWidth: 0 } },
      h('div', { class: 'inc-t', title: c.names?.join('\n') }, c.title, c.fits ? badge(T('подходит к коду сбоя', 'fits the stop code'), 'serious') : null),
      h('div', { class: 'inc-d' }, c.sub)),
    h('div', { class: 'chg-when' }, when && h('b', null, when), date(new Date(c.ts).toISOString(), !c.day)));
}

function changesCard(incs) {
  const se = lastSeries(incs, data.logFrom);
  if (!se) return null;
  const n = se.list.length;
  const code = se.list.find((x) => isGpuCode(x.code))?.code || se.first.code;
  const list = before(changes, se.first.ts, code);
  const when = date(se.first.time);
  const total = countLabel(n, ['сбой', 'сбоя', 'сбоев'], ['crash', 'crashes']);
  const lead = se.quiet
    ? T(`До ${when} сбоев не было ${se.quiet} ${plural(se.quiet, ['день', 'дня', 'дней'], ['', ''])}${se.sinceLog ? ' или дольше: журнал хранится только с этого времени' : ''}. С тех пор — ${total}.`,
        `No crashes for ${se.quiet} days${se.sinceLog ? ' or more (the log goes back no further)' : ''} before ${when}. Since then: ${total}.`)
    : T(`Самый ранний сбой этой серии — ${when}, всего ${total}. Журнал не хранит достаточно, чтобы узнать, были ли сбои раньше.`,
        `The earliest crash in this series is ${when}, ${total} in total. The log does not go back far enough to tell whether there were crashes before it.`);
  return card(T('Что изменилось перед сбоями', 'What changed before the crashes'), { iconName: 'search', cls: 'pad-0', sub: T(`Последняя серия сбоев и ${BEFORE_DAYS} дней до её начала`, `The latest series of crashes and the ${BEFORE_DAYS} days before it began`),
    actions: btn(T('Все изменения за 90 дней', 'All changes in 90 days'), showChanges, { small: true, kind: 'ghost', iconName: 'list' }) },
    h('p', { class: 'chg-lead' }, lead),
    list.length ? h('div', null, list.slice(0, 8).map((c) => changeRow(c, se.first.ts)), list.length > 8 ? h('p', { class: 'chg-lead dim' }, T(`и ещё ${list.length - 8} — в списке всех изменений`, `and ${list.length - 8} more in the full list`)) : null) : null,
    h('p', { class: 'chg-lead dim' }, list.length
      ? T('Совпадение по времени — ещё не доказательство. Начните с верхней строки: откатите драйвер или обновление и посмотрите, повторится ли сбой.', 'Close in time is not proof. Start from the top row: roll back the driver or update and see whether the crash returns.')
      : T('За эти дни не видно ни новых драйверов, ни обновлений, ни программ. Тогда вероятнее железо: питание, перегрев, память или разгон.', 'No new drivers, updates or programs in those days. Hardware is more likely then: power, overheating, memory or overclocking.')));
}

function showChanges() {
  modal(T('Изменения за 90 дней', 'Changes in 90 days'), changes.length ? h('div', { class: 'chg-all' }, changes.map((c) => changeRow(c))) : h('div', { class: 'table-empty' }, T('Изменений не найдено', 'No changes found')), { wide: true });
}

// ---------- timeline modal ----------
async function showTimeline(at, title) {
  const body = h('div', null, loader(T('Читаю журналы…', 'Reading event logs…')));
  modal(`${T('Что происходило', 'What happened')}: ${title}`, body, { wide: true });
  const args = at ? ['-At', at] : [];
  const r = await run(ctx, 'incidents', 'timeline.ps1', args).promise;
  clear(body);
  if (!r) { body.append(h('p', null, T('Не удалось прочитать журналы', 'Could not read the event logs'))); return; }
  const mark = new Date(r.at).getTime();
  const evs = arr(r.events);
  const lvl = { 1: T('Критическая', 'Critical'), 2: T('Ошибка', 'Error'), 3: T('Предупреждение', 'Warning'), 4: T('Сведения', 'Information'), 0: T('Сведения', 'Information') };
  body.append(
    h('p', { class: 'muted small', style: { marginTop: 0 } }, T(`События с ${date(r.from)} по ${date(r.to)}. ${r.boot ? 'Красной полосой отмечена последующая загрузка Windows' : 'Красной полосой отмечен момент сбоя'} — события прямо перед ней самые важные.`, `Events from ${date(r.from)} to ${date(r.to)}. The red bar marks ${r.boot ? 'the next Windows boot' : 'the moment of the crash'}; the events right before it matter most.`)),
    r.boot && r.lastAlive && h('div', { class: 'banner tone-info' }, icon('clock'), h('div', null, h('div', { class: 'b-t' }, `${T('Последняя запись в журнале перед перезагрузкой', 'Last log entry before the restart')}: ${new Date(r.lastAlive).toLocaleTimeString(LOCALE)}`), h('div', { class: 'b-d' }, T('Примерно в это время система перестала отвечать. Если до этого нет ошибок — сбой был мгновенным (питание, железо, разгон).', 'The system stopped responding at about this time. No errors before it means the failure was instant: power, hardware or overclocking.')))),
    evs.length ? h('div', { class: 'tl' }, (() => {
      const rows = []; let marked = false;
      for (const e of evs) {
        const t = new Date(e.time).getTime();
        if (!marked && t >= mark) { rows.push(h('div', { class: 'tl-row mark' }, h('div', { class: 'tl-time' }, new Date(mark).toLocaleTimeString(LOCALE)), h('div', { class: 'tl-dot l1' }), h('div', null, h('div', { class: 'tl-src' }, r.boot ? T('⚡ Загрузка Windows', '⚡ Windows boot') : T('⚡ Момент сбоя', '⚡ Crash'))))); marked = true; }
        rows.push(h('div', { class: 'tl-row' }, h('div', { class: 'tl-time' }, new Date(e.time).toLocaleTimeString(LOCALE)), h('div', { class: `tl-dot l${e.level}` }),
          h('div', null, h('div', { class: 'tl-src' }, `${e.provider} · ${e.id}`, h('span', { class: 'dim', style: { fontWeight: 400 } }, ` · ${lvl[e.level] || ''} · ${e.log}`)), h('div', { class: 'tl-msg selectable' }, e.msg))));
      }
      return rows;
    })()) : h('div', { class: 'table-empty' }, T('В этом окне нет предупреждений и ошибок', 'No warnings or errors in this window')),
    arr(r.reliability).length ? h('div', { style: { marginTop: '18px' } }, h('h4', { style: { margin: '0 0 8px' } }, T('Монитор стабильности', 'Reliability Monitor')),
      table([{ label: T('Время', 'Time'), render: (x) => date(x.time), cls: 'nowrap' }, { label: T('Источник', 'Source'), render: (x) => x.product || x.source }, { label: T('Сообщение', 'Message'), key: 'msg' }], arr(r.reliability))) : null);
  const ch = before(changes, mark);
  if (ch.length) body.append(h('h4', { style: { margin: '18px 0 0' } }, T(`Что менялось за ${BEFORE_DAYS} дней до этого`, `What changed in the ${BEFORE_DAYS} days before`)), h('div', { class: 'chg-all' }, ch.map((c) => changeRow(c))));
  // jump to the moment of the crash: the events right before it matter most
  requestAnimationFrame(() => body.querySelector('.tl-row.mark')?.scrollIntoView({ block: 'center' }));
}

// ---------- WinDbg ----------
async function analyze(dump) {
  const con = logConsole();
  const res = h('div');
  const body = h('div', { class: 'stack' }, h('p', { class: 'muted small', style: { margin: 0 } }, dump.path), res, con.el);
  let job;
  const m = modal(T('Разбор дампа через WinDbg', 'Dump analysis with WinDbg'), body, { wide: true, onClose: () => job && job.cancel() });
  const check = await run(ctx, 'incidents', 'windbg.ps1').promise;
  if (!check) return;
  if (check.needInstall) {
    const ok = await new Promise((resolve) => {
      res.append(h('div', { class: 'banner tone-info' }, icon('info'), h('div', null, h('div', { class: 'b-t' }, T('Нужен отладчик WinDbg от Microsoft', 'This needs the Microsoft WinDbg debugger')), h('div', { class: 'b-d' }, T('Бесплатный, около 150 МБ, ставится через winget.', 'Free, about 150 MB, installed with winget.'))),
        btn(T('Установить', 'Install'), () => resolve(true), { kind: 'primary', small: true }), btn(T('Отмена', 'Cancel'), () => resolve(false), { small: true })));
    });
    clear(res);
    if (!ok) { m.close(); return; }
    job = run(ctx, 'incidents', 'windbg.ps1', ['-Install'], (e) => e.t === 'log' && con.add(e.line, e.level));
    const r = await job.promise;
    if (!r || r.needInstall) { con.add(T('Не удалось установить WinDbg', 'Could not install WinDbg'), 'error'); return; }
  }
  res.append(loader(T('Анализирую… первый раз скачиваются символы Microsoft (3–10 минут)', 'Analyzing… the first run downloads Microsoft symbols (3–10 minutes)')));
  job = run(ctx, 'incidents', 'windbg.ps1', ['-Dump', dump.path], (e) => e.t === 'log' && con.add(e.line, e.level));
  const r = await job.promise;
  job = null;
  clear(res);
  if (!r) return;
  if (r.error !== 'admin') window.api.notify({ title: T('Дамп разобран', 'Dump analysis finished'), body: `${T('Вероятная причина', 'Probable cause')}: ${r.cause || r.image || '—'}`, page: 'incidents' });
  if (r.error === 'admin') { res.append(h('p', null, T('Нужны права администратора', 'Administrator rights are needed'))); return; }
  const bc = r.bugcheck ? bugcheck(r.bugcheck.replace(/^0x0*/i, '0x')) : null;
  res.append(card(T('Результат', 'Result'), { iconName: 'bug', cls: 'flat' },
    h('dl', { class: 'kv selectable' },
      h('dt', null, T('Вероятная причина', 'Probable cause')), h('dd', null, h('b', { class: 'c-warning' }, r.cause || r.image || '—')),
      h('dt', null, T('Код', 'Code')), h('dd', null, bc ? `${bc.code} ${r.bugcheckStr || bc.name}` : r.bugcheckStr || '—'),
      bc && [h('dt', null, T('Что это значит', 'What it means')), h('dd', null, bc.text)],
      h('dt', null, T('Модуль', 'Module')), h('dd', null, [r.module, r.image].filter(Boolean).join(' · ') || '—'),
      h('dt', null, T('Процесс', 'Process')), h('dd', null, r.process || '—'),
      h('dt', null, T('Сигнатура', 'Bucket')), h('dd', { class: 'mono' }, r.bucket || '—')),
    h('div', { class: 'row', style: { marginTop: '12px' } },
      btn(T('Сохранить полный вывод', 'Save full output'), async () => { const p = await window.api.saveReport(`windbg-${dump.name.replace(/\.dmp$/i, '')}.txt`, r.text); if (p) toast(T('Сохранено', 'Saved'), 'good'); }, { small: true, iconName: 'download' }))));
}
