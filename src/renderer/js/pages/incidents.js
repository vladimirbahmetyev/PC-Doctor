import { h, s, card, btn, badge, table, clear, loader, date, num, arr, modal, tip, esc, logConsole, toast, countLabel, clean, bytes } from '../ui.js';
import { icon } from '../icons.js';
import { run } from '../run.js';
import { bugcheck, LIVE_FOLDERS } from '../knowledge.js';

let root, ctx, data = null, loading = false;

export default {
  id: 'incidents', title: 'Сбои и зависания', icon: 'bolt',
  mount(el, c) { root = el; ctx = c; load(); },
};

async function load() {
  loading = true;
  clear(root).append(header(), loader('Ищу аварийные выключения, синие экраны и дампы…'));
  data = await run(ctx, 'incidents', 'incidents.ps1').promise;
  loading = false;
  render();
}

function header() {
  return h('div', { class: 'page-h' },
    h('div', null, h('h1', null, 'Сбои и зависания'), h('p', null, 'Аварийные выключения, синие экраны и зависания видеодрайвера за 90 дней — с объяснением и тем, что им предшествовало.')),
    h('div', { class: 'actions' }, btn('Что было перед последней перезагрузкой', () => showTimeline(null, 'Последняя загрузка'), { iconName: 'clock' }), btn('Обновить', load, { iconName: 'refresh', disabled: loading })));
}

// merge events of one crash (41 + 6008 + 1001 within a few minutes) into one incident
function buildIncidents(d) {
  const ev = arr(d.events).map((e) => ({ ...e, ts: new Date(e.time).getTime() })).sort((a, b) => b.ts - a.ts);
  const out = [];
  for (const e of ev) {
    let inc = out.find((x) => Math.abs(x.ts - e.ts) < 10 * 60 * 1000);
    if (!inc) { inc = { ts: e.ts, time: e.time, events: [] }; out.push(inc); }
    inc.events.push(e);
  }
  for (const inc of out) {
    const bc = inc.events.find((e) => e.kind === 'bugcheck');
    const kp = inc.events.find((e) => e.kind === 'kp41');
    const un = inc.events.find((e) => e.kind === 'unexpected');
    const code = bc?.bugcheck || (kp && kp.bugcheck !== '0x0' ? kp.bugcheck : null);
    inc.code = code;
    inc.kind = code ? 'bsod' : 'hard';
    inc.downAt = un?.downAt ? clean(un.downAt) : null;
    inc.powerButton = kp?.powerButton;
    inc.sleep = kp?.sleep;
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
  bsod: { label: 'Синий экран', tone: 'critical', icon: 'x-circle' },
  hard: { label: 'Аварийное выключение', tone: 'serious', icon: 'power' },
  live: { label: 'Зависание драйвера', tone: 'warning', icon: 'alert' },
};

function render() {
  clear(root).append(header());
  if (!data) return;
  const incs = buildIncidents(data);
  if (!data.isAdmin) {
    root.append(h('div', { class: 'banner tone-warning' }, icon('admin'), h('div', null, h('div', { class: 'b-t' }, 'Коды ошибок из дампов не видны'), h('div', { class: 'b-d' }, 'Чтение дампов памяти и разбор через WinDbg требуют прав администратора.')), btn('Перезапустить от админа', ctx.relaunch, { kind: 'primary', small: true, iconName: 'shield' })));
  }
  const n = (k) => incs.filter((x) => x.kind === k).length;
  root.append(h('div', { class: 'grid g-4', style: { marginBottom: '16px' } },
    statTile('Синие экраны', n('bsod'), 'critical'), statTile('Аварийные выключения', n('hard'), 'serious'),
    statTile('Зависания видео/драйверов', n('live'), 'warning'), statTile('Зависания программ (30 д)', arr(data.hangs).length, 'neutral')));

  root.append(card('Хронология за 90 дней', { iconName: 'clock', sub: 'Каждая отметка — инцидент. Наведите для подробностей.' }, strip(incs)));
  root.append(h('div', { class: 'section-gap' }));

  if (!incs.length) root.append(card(null, {}, h('div', { class: 'empty' }, h('div', { class: 'empty-ic' }, icon('check-circle')), h('p', null, 'За 90 дней не было ни аварийных выключений, ни синих экранов. Отлично!'))));
  else root.append(card('Инциденты', { iconName: 'bolt', cls: 'pad-0' }, h('div', null, incs.map(incRow))));

  if (arr(data.whea).length) {
    root.append(h('div', { class: 'section-gap' }), card('Аппаратные ошибки (WHEA)', { iconName: 'cpu', sub: 'Сообщения процессора/памяти/PCIe о сбоях' },
      table([{ label: 'Время', render: (r) => date(r.time), cls: 'nowrap' }, { label: 'ID', key: 'id' }, { label: 'Уровень', key: 'level' }, { label: 'Сообщение', key: 'msg' }], arr(data.whea))));
  }
  root.append(h('div', { class: 'section-gap' }), card('Файлы дампов', { iconName: 'file', sub: 'Minidump, LiveKernelReports и MEMORY.DMP' },
    table([
      { label: 'Дата', render: (r) => date(r.time), cls: 'nowrap' },
      { label: 'Тип', render: (r) => badge({ mini: 'Мини-дамп', live: 'Live', full: 'Полный' }[r.kind], 'neutral') },
      { label: 'Код', render: (r) => (r.code ? h('div', null, h('b', { class: 'mono' }, r.code), h('div', { class: 'small dim' }, bugcheck(r.code).name)) : h('span', { class: 'dim small' }, r.note || '—')) },
      { label: 'Файл', render: (r) => h('span', { class: 'mono small' }, r.path) },
      { label: 'Размер', render: (r) => `${num(r.mb, 1)} МБ`, cls: 'num' },
      { label: '', cls: 'act', render: (r) => h('div', { class: 'row' }, btn('WinDbg', () => analyze(r), { small: true, iconName: 'bug', disabled: !data.isAdmin }), h('button', { class: 'icon-btn', title: 'Показать в папке', onclick: () => window.api.reveal(r.path) }, icon('folder-open'))) },
    ], arr(data.dumps), { empty: 'Дампов нет' })));
}

function statTile(label, v, tone) {
  return h('section', { class: 'card stat' }, h('div', { class: 'stat-top' }, label), h('div', { class: `stat-v ${v && tone !== 'neutral' ? 'c-' + tone : ''}` }, num(v)));
}

function incRow(inc) {
  const k = KIND[inc.kind];
  const bc = inc.code ? bugcheck(inc.code) : null;
  let title = k.label, desc;
  if (inc.kind === 'live') { title = LIVE_FOLDERS[inc.folder] || `Зависание (${inc.folder})`; desc = bc ? `${bc.code} ${bc.name}. ${bc.text}` : 'Windows сохранила «живой» дамп без перезагрузки. Код виден с правами администратора.'; }
  else if (bc) desc = `${bc.code} ${bc.name}. ${bc.text}`;
  else desc = bugcheck('0x0').text;
  const d = new Date(inc.time);
  return h('div', { class: 'inc' },
    h('div', { class: 'inc-date' }, h('b', null, d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })), d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })),
    h('div', null,
      h('div', { class: 'inc-t' }, h('span', { class: `c-${k.tone}` }, icon(k.icon)), title, bc && badge(bc.code, k.tone),
        inc.powerButton ? badge('нажата кнопка питания', 'neutral') : null, inc.sleep ? badge('во время сна', 'neutral') : null),
      h('div', { class: 'inc-d' }, desc),
      inc.downAt && h('div', { class: 'inc-d dim' }, `Система перестала отвечать примерно в ${inc.downAt}`)),
    h('div', { class: 'row' },
      inc.dump && data.isAdmin && btn('WinDbg', () => analyze(inc.dump), { small: true, iconName: 'bug' }),
      btn('Что было до', () => showTimeline(inc.time, title), { small: true, iconName: 'clock' })));
}


function strip(incs) {
  const W = 1000, H = 86, days = 90, top = 6, cell = (W - 10) / days;
  const now = new Date(); now.setHours(23, 59, 59, 999);
  const tones = { bsod: '#dc3c3d', hard: '#f18a59', live: '#fbb315' };
  const svg = s('svg', { class: 'strip', viewBox: `0 0 ${W} ${H}` });
  const byDay = {};
  for (const i of incs) { const di = Math.floor((now - i.ts) / 864e5); if (di < days) (byDay[di] ||= []).push(i); }
  for (let d = 0; d < days; d++) {
    const x = W - 5 - (d + 1) * cell;
    const list = byDay[d] || [];
    const g = s('g');
    g.append(s('rect', { class: 'day', x: x + 1, y: top, width: cell - 2, height: 48, rx: 3 }));
    list.slice(0, 4).forEach((inc, j) => g.append(s('rect', { x: x + 1, y: top + 48 - (j + 1) * 12 + 1, width: cell - 2, height: 10, rx: 2.5, fill: tones[inc.kind] })));
    const day = new Date(now - d * 864e5);
    g.addEventListener('mousemove', (e) => tip(e, `<b>${esc(day.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }))}</b><div class="tt-sub">${list.length ? list.map((i) => esc(KIND[i.kind].label + (i.code ? ' ' + i.code : '') + ' · ' + new Date(i.time).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }))).join('<br>') : 'Без происшествий'}</div>`));
    g.addEventListener('mouseleave', (e) => tip(e, null));
    svg.append(g);
    if (day.getDate() === 1 || d === days - 1) svg.append(s('text', { class: 'ax', x: x + 1, y: 72 }, day.toLocaleDateString('ru-RU', { month: 'short' })));
  }
  return h('div', null, svg, h('div', { class: 'legend' }, Object.entries(KIND).map(([k, v]) => h('span', null, h('i', { style: { background: tones[k] } }), v.label))));
}

// ---------- timeline modal ----------
async function showTimeline(at, title) {
  const body = h('div', null, loader('Читаю журналы…'));
  modal(`Что происходило: ${title}`, body, { wide: true });
  const args = at ? ['-At', at] : [];
  const r = await run(ctx, 'incidents', 'timeline.ps1', args).promise;
  clear(body);
  if (!r) { body.append(h('p', null, 'Не удалось прочитать журналы')); return; }
  const mark = new Date(r.at).getTime();
  const evs = arr(r.events);
  const lvl = { 1: 'Критическая', 2: 'Ошибка', 3: 'Предупреждение', 4: 'Сведения', 0: 'Сведения' };
  body.append(
    h('p', { class: 'muted small', style: { marginTop: 0 } }, `События с ${date(r.from)} по ${date(r.to)}. ${r.boot ? 'Красной полосой отмечена последующая загрузка Windows' : 'Красной полосой отмечен момент сбоя'} — события прямо перед ней самые важные.`),
    r.boot && r.lastAlive && h('div', { class: 'banner tone-info' }, icon('clock'), h('div', null, h('div', { class: 'b-t' }, `Последняя запись в журнале перед перезагрузкой: ${new Date(r.lastAlive).toLocaleTimeString('ru-RU')}`), h('div', { class: 'b-d' }, 'Примерно в это время система перестала отвечать. Если до этого нет ошибок — сбой был мгновенным (питание, железо, разгон).'))),
    evs.length ? h('div', { class: 'tl' }, (() => {
      const rows = []; let marked = false;
      for (const e of evs) {
        const t = new Date(e.time).getTime();
        if (!marked && t >= mark) { rows.push(h('div', { class: 'tl-row mark' }, h('div', { class: 'tl-time' }, new Date(mark).toLocaleTimeString('ru-RU')), h('div', { class: 'tl-dot l1' }), h('div', null, h('div', { class: 'tl-src' }, r.boot ? '⚡ Загрузка Windows' : '⚡ Момент сбоя')))); marked = true; }
        rows.push(h('div', { class: 'tl-row' }, h('div', { class: 'tl-time' }, new Date(e.time).toLocaleTimeString('ru-RU')), h('div', { class: `tl-dot l${e.level}` }),
          h('div', null, h('div', { class: 'tl-src' }, `${e.provider} · ${e.id}`, h('span', { class: 'dim', style: { fontWeight: 400 } }, ` · ${lvl[e.level] || ''} · ${e.log}`)), h('div', { class: 'tl-msg selectable' }, e.msg))));
      }
      return rows;
    })()) : h('div', { class: 'table-empty' }, 'В этом окне нет предупреждений и ошибок'),
    arr(r.reliability).length ? h('div', { style: { marginTop: '18px' } }, h('h4', { style: { margin: '0 0 8px' } }, 'Монитор стабильности'),
      table([{ label: 'Время', render: (x) => date(x.time), cls: 'nowrap' }, { label: 'Источник', render: (x) => x.product || x.source }, { label: 'Сообщение', key: 'msg' }], arr(r.reliability))) : null);
  // jump to the moment of the crash: the events right before it matter most
  requestAnimationFrame(() => body.querySelector('.tl-row.mark')?.scrollIntoView({ block: 'center' }));
}

// ---------- WinDbg ----------
async function analyze(dump) {
  const con = logConsole();
  const res = h('div');
  const body = h('div', { class: 'stack' }, h('p', { class: 'muted small', style: { margin: 0 } }, dump.path), res, con.el);
  let job;
  const m = modal('Разбор дампа через WinDbg', body, { wide: true, onClose: () => job && job.cancel() });
  const check = await run(ctx, 'incidents', 'windbg.ps1').promise;
  if (!check) return;
  if (check.needInstall) {
    const ok = await new Promise((resolve) => {
      res.append(h('div', { class: 'banner tone-info' }, icon('info'), h('div', null, h('div', { class: 'b-t' }, 'Нужен отладчик WinDbg от Microsoft'), h('div', { class: 'b-d' }, 'Бесплатный, около 150 МБ, ставится через winget.')),
        btn('Установить', () => resolve(true), { kind: 'primary', small: true }), btn('Отмена', () => resolve(false), { small: true })));
    });
    clear(res);
    if (!ok) { m.close(); return; }
    job = run(ctx, 'incidents', 'windbg.ps1', ['-Install'], (e) => e.t === 'log' && con.add(e.line, e.level));
    const r = await job.promise;
    if (!r || r.needInstall) { con.add('Не удалось установить WinDbg', 'error'); return; }
  }
  res.append(loader('Анализирую… первый раз скачиваются символы Microsoft (3–10 минут)'));
  job = run(ctx, 'incidents', 'windbg.ps1', ['-Dump', dump.path], (e) => e.t === 'log' && con.add(e.line, e.level));
  const r = await job.promise;
  job = null;
  clear(res);
  if (!r) return;
  if (r.error === 'admin') { res.append(h('p', null, 'Нужны права администратора')); return; }
  const bc = r.bugcheck ? bugcheck(r.bugcheck.replace(/^0x0*/i, '0x')) : null;
  res.append(card('Результат', { iconName: 'bug', cls: 'flat' },
    h('dl', { class: 'kv selectable' },
      h('dt', null, 'Вероятная причина'), h('dd', null, h('b', { class: 'c-warning' }, r.cause || r.image || '—')),
      h('dt', null, 'Код'), h('dd', null, bc ? `${bc.code} ${r.bugcheckStr || bc.name}` : r.bugcheckStr || '—'),
      bc && [h('dt', null, 'Что это значит'), h('dd', null, bc.text)],
      h('dt', null, 'Модуль'), h('dd', null, [r.module, r.image].filter(Boolean).join(' · ') || '—'),
      h('dt', null, 'Процесс'), h('dd', null, r.process || '—'),
      h('dt', null, 'Сигнатура'), h('dd', { class: 'mono' }, r.bucket || '—')),
    h('div', { class: 'row', style: { marginTop: '12px' } },
      btn('Сохранить полный вывод', async () => { const p = await window.api.saveReport(`windbg-${dump.name.replace(/\.dmp$/i, '')}.txt`, r.text); if (p) toast('Сохранено', 'good'); }, { small: true, iconName: 'download' }))));
}
