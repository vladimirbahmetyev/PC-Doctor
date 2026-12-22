import { T, plural, LOCALE } from '../i18n.js';
import { h, s, card, btn, badge, meter, ring, bytes, date, duration, num, clear, loader, tip, esc, arr, toneIcon, countLabel } from '../ui.js';
import { icon } from '../icons.js';
import { run } from '../run.js';
import { groupCrashes, counts as crashCounts } from '../crashes.js';

let root, ctx, data, loading = false;
// живые показания (live.ps1): идут, пока открыт «Обзор» и окно видно
let live = null, liveJob = null, shown = false, tilesEl = null, disksEl = null;

export default {
  id: 'overview', title: T('Обзор', 'Overview'), icon: 'home',
  mount(el, c) {
    root = el; ctx = c; shown = true; load();
    document.addEventListener('visibilitychange', () => (document.hidden ? stopLive() : startLive()));
  },
  show() { shown = true; if (data && !loading) render(); startLive(); }, // перерисовать: могли отметить сбой как ручной
  hide() { shown = false; stopLive(); },
};

function startLive() {
  if (liveJob || !shown || !data || document.hidden) return;
  const job = window.api.run('live.ps1', [], (m) => { if (m.t === 'sample') onSample(m.data); });
  liveJob = job;
  job.promise.finally(() => { if (liveJob === job) liveJob = null; });
}
function stopLive() {
  if (!liveJob) return;
  liveJob.cancel();
  liveJob = null;
}
function onSample(s) {
  live = s;
  if (!data || !tilesEl?.isConnected) return;
  const t = tiles(data), dk = disks(data);
  tilesEl.replaceWith(t); disksEl.replaceWith(dk);
  tilesEl = t; disksEl = dk;
}

async function load() {
  if (loading) return;
  loading = true;
  clear(root).append(header(), loader(T('Собираю сведения о системе…', 'Collecting system information…')));
  data = await run(ctx, 'overview', 'overview.ps1').promise;
  loading = false;
  render();
  startLive();
}

function header() {
  const hr = new Date().getHours();
  const hello = hr < 5 ? T('Доброй ночи', 'Good night') : hr < 12 ? T('Доброе утро', 'Good morning') : hr < 18 ? T('Добрый день', 'Good afternoon') : T('Добрый вечер', 'Good evening');
  return h('div', { class: 'page-h' },
    h('div', null, h('h1', null, hello), h('p', null, data ? `${data.computer} · ${data.os.caption.replace('Майкрософт ', 'Microsoft ')} ${data.os.version} (${T('сборка', 'build')} ${data.os.build})` : T('Состояние компьютера', 'PC health'))),
    h('div', { class: 'actions' }, btn(T('Обновить', 'Refresh'), load, { iconName: 'refresh', disabled: loading })));
}

// Две оценки: «сейчас» — то, что можно исправить тут же; «стабильность» — сбои за 30 дней
function findings(d) {
  const f = [];
  for (const v of arr(d.volumes)) {
    const p = v.free / v.size;
    if (p < 0.1) f.push({ tone: 'critical', t: T(`Почти нет места на ${v.letter}:`, `Almost no space on ${v.letter}:`), d: T(`Свободно ${bytes(v.free)} из ${bytes(v.size)}`, `${bytes(v.free)} free of ${bytes(v.size)}`), go: 'space' });
    else if (p < 0.2) f.push({ tone: 'warning', t: T(`Мало места на ${v.letter}:`, `Low space on ${v.letter}:`), d: T(`Свободно ${bytes(v.free)} (${Math.round(p * 100)}%)`, `${bytes(v.free)} free (${Math.round(p * 100)}%)`), go: 'space' });
  }
  for (const pd of arr(d.disks)) {
    if (pd.health && pd.health !== 'Healthy') f.push({ tone: 'critical', t: T(`Диск «${pd.name}» — ${pd.health}`, `Disk "${pd.name}": ${pd.health}`), d: T('Windows сообщает о проблеме с диском. Сделайте резервную копию.', 'Windows reports a problem with the disk. Back up your data.') });
    if (pd.temp && pd.temp >= 70) f.push({ tone: 'warning', t: T(`Горячий диск: ${pd.temp} °C`, `Hot disk: ${pd.temp} °C`), d: pd.name });
    if (pd.wear != null && pd.wear >= 80) f.push({ tone: 'serious', t: T(`Износ SSD ${pd.wear}%`, `SSD wear ${pd.wear}%`), d: pd.name });
  }
  const c = d.counts || {};
  if (c.problemDevices) f.push({ tone: 'warning', t: countLabel(c.problemDevices, ['устройство с ошибкой', 'устройства с ошибками', 'устройств с ошибками'], ['device with an error', 'devices with errors']), d: T('Подробности — в диагностике', 'Details in Diagnostics'), go: 'diag' });
  const thirdAv = arr(d.av).some((a) => !/defender/i.test(a.name));
  if (!d.defender?.rtp && !thirdAv) f.push({ tone: 'critical', t: T('Защита в реальном времени выключена', 'Real-time protection is off'), d: T('Microsoft Defender не защищает компьютер', 'Microsoft Defender is not protecting this PC') });
  if (d.defender?.sig && (Date.now() - new Date(d.defender.sig)) / 864e5 > 7) f.push({ tone: 'warning', t: T('Антивирусные базы устарели', 'Antivirus definitions are out of date'), d: T('Обновлены ', 'Updated ') + date(d.defender.sig, false) });
  const up = (Date.now() - new Date(d.os.boot)) / 1000;
  if (up > 7 * 86400) f.push({ tone: 'info', t: T(`Без перезагрузки ${duration(up)}`, `No restart for ${duration(up)}`), d: T('Перезагрузка применит обновления и освободит память', 'A restart applies updates and frees memory') });
  if (d.battery?.health && d.battery.health < 70) f.push({ tone: 'warning', t: T(`Износ батареи: осталось ${d.battery.health}%`, `Battery wear: ${d.battery.health}% capacity left`), d: `${d.battery.cycles ?? '?'} ${T('циклов', 'cycles')}` });
  return f;
}

const DAYS = 30;
const CRASH_PENALTY = { bsod: 20, hard: 12 };

function stabilityFindings(d) {
  const f = [];
  const inc = groupCrashes(d.crashes).filter((x) => Date.now() - x.ts < DAYS * 864e5 && crashCounts(ctx, x));
  const ago = (x) => Math.floor((Date.now() - x.ts) / 864e5);
  for (const x of inc) {
    const left = DAYS - ago(x);
    const when = date(x.time);
    const out = T(`перестанет учитываться через ${left} ${plural(left, ['день', 'дня', 'дней'], ['day', 'days'])}`, `stops counting in ${left} ${plural(left, ['день', 'дня', 'дней'], ['day', 'days'])}`);
    f.push(x.kind === 'bsod'
      ? { tone: 'serious', pen: CRASH_PENALTY.bsod, t: T(`Синий экран ${x.code}`, `Blue screen ${x.code}`), d: `${when} · ${out}`, go: 'incidents' }
      : { tone: 'warning', pen: CRASH_PENALTY.hard, t: T('Аварийное выключение', 'Unexpected shutdown'), d: `${when} · ${out}`, go: 'incidents' });
  }
  // индекс Windows сам накопительный (взвешенно за ~4 недели), поэтому берём последнее значение
  const avg = arr(d.stability).at(-1)?.v ?? null;
  if (avg != null && avg < 3) f.push({ tone: 'serious', pen: 16, t: T(`Индекс стабильности Windows: ${num(avg, 1)} из 10`, `Windows stability index: ${num(avg, 1)} of 10`), d: T('Windows считает его по последним неделям, включая сбои программ', 'Windows rates the last few weeks, app failures included'), go: 'incidents' });
  else if (avg != null && avg < 6) f.push({ tone: 'warning', pen: 7, t: T(`Индекс стабильности Windows: ${num(avg, 1)} из 10`, `Windows stability index: ${num(avg, 1)} of 10`), d: T('Windows считает его по последним неделям, включая сбои программ', 'Windows rates the last few weeks, app failures included'), go: 'incidents' });
  return f;
}

const PENALTY = { critical: 30, serious: 16, warning: 7, info: 0 };
const pen = (x) => x.pen ?? PENALTY[x.tone] ?? 0;
const toneOf = (v) => (v >= 85 ? 'good' : v >= 65 ? 'warning' : v >= 40 ? 'serious' : 'critical');

function score(f, verdicts) {
  const lost = f.reduce((a, x) => a + pen(x), 0);
  const v = Math.max(5, 100 - lost);
  const tone = toneOf(v);
  return { v, tone, lost, verdict: verdicts[tone] };
}

// «i» у заголовка: за что и сколько баллов снято
function scoreInfo(title, f, sc, legend) {
  const hit = f.filter(pen).sort((a, b) => pen(b) - pen(a));
  const rows = hit.map((x) => `<div class="tt-row"><b class="c-${x.tone}">−${pen(x)}</b><span>${esc(x.t)}</span></div>`).join('');
  const html = `<b>${esc(title)}</b>`
    + (hit.length ? `<div class="tt-rows">${rows}</div>` : `<div class="tt-sub">${T('Ничего не снято', 'Nothing deducted')}</div>`)
    + `<div class="tt-total">100 − ${sc.lost} = ${sc.v}${100 - sc.lost < 5 ? T(' (не меньше 5)', ' (5 at least)') : ''}</div>`
    + `<div class="tt-sub">${legend}</div>`;
  const show = (e) => tip(e, html);
  return h('span', { class: 'score-i', tabindex: 0, 'aria-label': title, onmouseenter: show, onmousemove: show, onmouseleave: (e) => tip(e, null) }, icon('info'));
}

function findingList(f, okTitle, okText) {
  if (!f.length) return h('div', { class: 'findings' }, h('div', { class: 'finding' }, h('span', { class: 'c-good' }, icon('check-circle')), h('div', null, h('b', null, okTitle), h('span', { class: 'd' }, okText))));
  return h('div', { class: 'findings' }, f.slice(0, 6).map((x) => h('div', { class: `finding${x.go ? ' go' : ''}`, onclick: x.go ? () => ctx.go(x.go) : null },
    h('span', { class: `c-${x.tone === 'info' ? 'accent' : x.tone}` }, icon(toneIcon[x.tone])),
    h('div', { style: { minWidth: 0 } }, h('b', null, x.t), h('span', { class: 'd' }, x.d)))),
    f.length > 6 ? h('div', { class: 'finding-more' }, T(`и ещё ${f.length - 6}`, `and ${f.length - 6} more`)) : null);
}

const GLOW = { good: 'rgba(10,172,35,.12)', warning: 'rgba(251,179,21,.10)', serious: 'rgba(241,138,89,.12)', critical: 'rgba(220,60,61,.14)' };

function scorePane({ kicker, sc, f, info, sub, ok }) {
  return h('section', { class: 'card hero', style: { '--hero-glow': GLOW[sc.tone] } },
    h('div', { class: 'hero-top' },
      ring(sc.v / 100, { size: 112, stroke: 10, tone: sc.tone, label: String(sc.v), sub: T('из 100', 'of 100') }),
      h('div', { class: 'hero-body' },
        h('div', { class: 'hero-kicker' }, kicker),
        h('h2', { class: 'verdict-h' }, sc.verdict, info),
        h('p', { class: 'verdict-sub' }, sub))),
    findingList(f, ...ok));
}

function render() {
  clear(root).append(header());
  if (!data) { root.append(h('div', { class: 'card' }, T('Не удалось получить данные.', 'Could not get the data.'))); return; }
  const d = data;
  const f = findings(d);
  const sf = stabilityFindings(d);
  const now = score(f, { good: f.some(pen) ? T('В хорошем состоянии', 'In good shape') : T('Всё в порядке', 'All good'), warning: T('Есть что поправить', 'A few things to fix'), serious: T('Стоит заняться', 'Needs attention'), critical: T('Нужна помощь', 'Needs help') });
  const stb = score(sf, { good: T('Работает стабильно', 'Running stable'), warning: T('Были сбои', 'Some failures'), serious: T('Нестабильно', 'Unstable'), critical: T('Очень нестабильно', 'Very unstable') });
  const nowTitle = T('Состояние сейчас', 'Current state');
  const stbTitle = T(`Стабильность за ${DAYS} дней`, `Stability, last ${DAYS} days`);
  const hero = h('div', { class: 'grid g-2 heroes' },
    scorePane({ kicker: nowTitle, sc: now, f,
      info: scoreInfo(nowTitle, f, now, T('Критично −30, серьёзно −16, предупреждение −7, к сведению 0', 'Critical −30, serious −16, warning −7, note 0')),
      sub: f.some(pen) ? T('Это можно исправить, и оценка вырастет сразу после «Обновить»:', 'Fix these and the score goes up on the next Refresh:') : T('Исправлять нечего.', 'Nothing to fix.'),
      ok: [T('Всё отлично', 'All good'), T('Место, диски и защита в норме', 'Space, disks and protection are fine')] }),
    scorePane({ kicker: stbTitle, sc: stb, f: sf,
      info: scoreInfo(stbTitle, sf, stb, T(`Синий экран −${CRASH_PENALTY.bsod}, аварийное выключение −${CRASH_PENALTY.hard}, низкий индекс Windows −7 или −16. Сбой перестаёт учитываться через ${DAYS} дней.`, `Blue screen −${CRASH_PENALTY.bsod}, unexpected shutdown −${CRASH_PENALTY.hard}, low Windows index −7 or −16. A failure stops counting after ${DAYS} days.`)),
      sub: sf.length ? T('Растёт сама, когда сбои уходят из окна в 30 дней. Выключили ПК сами — отметьте это в «Сбоях».', 'Recovers by itself as failures leave the 30-day window. If you turned the PC off yourself, mark it in Crashes.') : T(`Ни одного сбоя за ${DAYS} дней.`, `No failures in ${DAYS} days.`),
      ok: [T('Без сбоев', 'No failures'), T('Ни синих экранов, ни аварийных выключений', 'No blue screens or unexpected shutdowns')] }));

  tilesEl = tiles(d);

  // volumes
  const vols = card(T('Диски', 'Disks'), { iconName: 'disk', sub: T('Свободное место на разделах', 'Free space on volumes'), actions: btn(T('Анализ места', 'Disk space'), () => ctx.go('space'), { small: true, kind: 'ghost', iconName: 'chevron' }) },
    ...arr(d.volumes).map((v) => {
      const used = (v.size - v.free) / v.size;
      const tone = v.free / v.size < 0.1 ? 'critical' : v.free / v.size < 0.2 ? 'warning' : 'accent';
      return h('div', { class: 'vol' },
        h('div', { class: 'vol-letter' }, v.letter),
        h('div', { class: 'vol-name' }, `${v.label || T('Локальный диск', 'Local Disk')} (${v.letter}:)`),
        h('div', { class: 'vol-free' }, `${bytes(v.free)} ${T('свободно', 'free')}`),
        h('div', { style: { gridColumn: '2 / 4' } }, meter(used, tone, { height: 8 })));
    }),
    h('div', { class: 'section-gap' }),
    (disksEl = disks(d)));

  const stab = card(T('Стабильность системы', 'System stability'), { iconName: 'heart', sub: T('Индекс надёжности Windows (10 — без сбоев)', 'Windows reliability index (10 = no failures)'), actions: btn(T('Монитор', 'Monitor'), () => window.api.sys('reliability'), { small: true, kind: 'ghost', iconName: 'external' }) },
    sparkline(arr(d.stability)));

  const sys = card(T('Система', 'System'), { iconName: 'device' },
    h('dl', { class: 'kv' },
      kv(T('Материнская плата', 'Motherboard'), d.model.board || d.model.model),
      kv('BIOS', `${d.model.bios} ${T('от', 'of')} ${date(d.model.biosDate, false)}`),
      kv(T('Процессор', 'Processor'), `${d.cpu.name} · ${d.cpu.cores} ${T('ядер', 'cores')} / ${d.cpu.threads} ${T('потоков', 'threads')}`),
      kv(T('Память', 'Memory'), arr(d.ram.modules).map((m) => `${m.slot}: ${m.vendor} ${m.part} ${m.gb} ${T('ГБ', 'GB')}`).join('\n') || '—'),
      kv(T('Видео', 'Graphics'), arr(d.gpus).map((g) => g.name).join(', ')),
      kv('Secure Boot', d.model.secureBoot ? T('Включён', 'On') : T('Выключен', 'Off')),
      kv(T('Windows установлена', 'Windows installed'), date(d.os.installed, false)),
      kv(T('Защита', 'Protection'), `${arr(d.av).map((a) => a.name).join(', ') || '—'}${d.defender?.sig ? ` · ${T('базы', 'definitions')} ${date(d.defender.sig, false)}` : ''}`),
      d.battery && kv(T('Батарея', 'Battery'), `${d.battery.charge}% · ${T('здоровье', 'health')} ${d.battery.health ?? '?'}% · ${d.battery.cycles ?? '?'} ${T('циклов', 'cycles')}`)));
  sys.querySelectorAll('dd').forEach((dd) => { dd.style.whiteSpace = 'pre-line'; });

  root.append(h('div', { class: 'stack' }, hero, tilesEl, h('div', { class: 'grid g-2' }, vols, h('div', { class: 'stack' }, stab, sys))));
}

const LIVE_TIP = T('Обновляется каждые несколько секунд', 'Updates every few seconds');
const liveDot = () => live && h('span', { class: 'live-dot', title: LIVE_TIP });
const deg = (v) => (v == null ? '' : `${Math.round(v)} °C`);
const rate = (b) => `${bytes(b || 0)}/${T('с', 's')}`;
const hot = (t, warm, burn) => (t >= burn ? 'c-critical' : t >= warm ? 'c-warning' : null);

// плитки: процессор, память, видеокарта, время работы; живые цифры поверх снимка overview.ps1
function tiles(d) {
  const L = live || {};
  const ram = L.ram || d.ram;
  const ramUsed = ram.total - ram.free;
  const mods = arr(d.ram.modules);
  const gpus = arr(d.gpus).filter((g) => !/virtual|remote|basic display|parsec|mirror/i.test(g.name));
  const mainGpu = gpus.find((g) => g.res) || gpus[0] || arr(d.gpus)[0];
  const uptime = (Date.now() - new Date(d.os.boot)) / 1000;
  const expo = mods.length && mods[0].configured > mods[0].speed;
  const cpuLoad = L.cpu?.load ?? d.cpu.load ?? 0;
  const cpuTemp = L.cpu?.temp;
  const g = L.gpu;
  const gpuName = (g?.name || mainGpu?.name || '—').replace(/NVIDIA GeForce |AMD Radeon /, '');

  const gpuTile = g && g.load != null
    ? stat('gpu', [T('Видеокарта', 'Graphics'), liveDot()],
        h('span', null, `${num(Math.round(g.load))}%`, h('small', null, T('загрузка', 'load')), g.temp != null && h('small', { class: hot(g.temp, 80, 88) }, ` · ${deg(g.temp)}`)),
        [gpuName, g.vramTotal && `${T('видеопамять', 'VRAM')} ${bytes(g.vramUsed * 1048576)} ${T('из', 'of')} ${bytes(g.vramTotal * 1048576)}`, g.power && `${Math.round(g.power)} ${T('Вт', 'W')}`].filter(Boolean).join(' · '),
        meter(g.load / 100, g.load > 95 ? 'warning' : 'accent'))
    : stat('gpu', T('Видеокарта', 'Graphics'), h('span', { class: 'ellipsis', style: { display: 'block', fontSize: '17px' } }, gpuName), mainGpu ? `${T('Драйвер', 'Driver')} ${mainGpu.driver}${mainGpu.res ? ` · ${mainGpu.res} @ ${mainGpu.hz} ${T('Гц', 'Hz')}` : ''}` : '');

  return h('div', { class: 'grid g-4' },
    stat('cpu', [T('Процессор', 'Processor'), liveDot()],
      h('span', null, `${num(cpuLoad)}%`, h('small', null, T('загрузка', 'load')), cpuTemp != null && h('small', { class: hot(cpuTemp, 85, 95) }, ` · ${deg(cpuTemp)}`)),
      d.cpu.name, meter(cpuLoad / 100, cpuLoad > 85 ? 'warning' : 'accent'),
      live && cpuTemp == null ? T('Температура процессора: Windows её не сообщает. Запустите LibreHardwareMonitor, и она появится здесь.', 'CPU temperature: Windows does not report it. Run LibreHardwareMonitor and it shows up here.') : null),
    stat('memory', [T('Память', 'Memory'), liveDot()], h('span', null, bytes(ramUsed), h('small', null, `${T('из', 'of')} ${bytes(ram.total)}`)), `${mods.length} × ${mods[0]?.gb ?? '?'} ${T('ГБ', 'GB')} · ${mods[0]?.configured || mods[0]?.speed || '?'} ${T('МТ/с', 'MT/s')}${expo ? ' · EXPO/XMP' : ''}`, meter(ramUsed / ram.total, ramUsed / ram.total > 0.9 ? 'warning' : 'accent')),
    gpuTile,
    stat('clock', T('Работает без перезагрузки', 'Uptime'), h('span', null, duration(uptime)), `${T('Включён', 'Started')} ${date(d.os.boot)}`));
}

// физические диски: здоровье из снимка, температура и активность — живые
function disks(d) {
  return h('div', { class: 'stack', style: { gap: '8px' } }, arr(d.disks).map((pd) => {
    const l = arr(live?.disks).find((x) => String(x.id) === String(pd.id));
    const temp = l?.temp ?? pd.temp;
    return h('div', { class: 'pdisk' },
      h('span', { class: pd.health === 'Healthy' ? 'c-good' : 'c-critical' }, icon(pd.health === 'Healthy' ? 'check-circle' : 'x-circle')),
      h('div', { style: { flex: 1, minWidth: 0 } },
        h('div', { class: 'ellipsis', style: { fontWeight: 600 } }, pd.name),
        h('div', { class: 'pdisk-meta' },
          h('span', null, `${pd.media} · ${pd.bus} · ${num(pd.gb)} ${T('ГБ', 'GB')}`),
          temp != null && h('span', { class: temp >= 70 ? 'c-warning' : '' }, deg(temp)),
          pd.wear != null && h('span', null, T(`износ ${pd.wear}%`, `wear ${pd.wear}%`)),
          pd.hours != null && h('span', null, T(`${num(pd.hours)} ч работы`, `${num(pd.hours)} h powered on`)),
          temp == null && !d.isAdmin && h('span', { class: 'dim' }, T('температура и износ — с правами админа', 'temperature and wear need admin rights'))),
        l && h('div', { class: 'pdisk-meta', title: LIVE_TIP },
          h('span', { class: 'live-dot' }),
          h('span', null, T(`активность ${l.busy}%`, `active ${l.busy}%`)),
          h('span', null, `${T('чтение', 'read')} ${rate(l.read)}`),
          h('span', null, `${T('запись', 'write')} ${rate(l.write)}`))),
      badge(pd.health === 'Healthy' ? T('Исправен', 'Healthy') : pd.health, pd.health === 'Healthy' ? 'good' : 'critical'));
  }));
}

function stat(ic, label, value, sub, extra, hint) {
  return h('section', { class: 'card stat', title: hint || null },
    h('div', { class: 'stat-top' }, h('span', { class: 'card-ic' }, icon(ic)), label),
    h('div', { class: 'stat-v' }, value),
    sub && h('div', { class: 'stat-sub', title: sub }, sub), extra);
}
const kv = (k, v) => [h('dt', null, k), h('dd', null, v)];

function sparkline(pts) {
  if (!pts.length) return h('div', { class: 'table-empty' }, T('Нет данных монитора стабильности', 'No Reliability Monitor data'));
  const W = 520, H = 120, pl = 22, pr = 6, pt = 8, pb = 20;
  const x = (i) => pl + (i * (W - pl - pr)) / Math.max(1, pts.length - 1);
  const y = (v) => pt + (1 - v / 10) * (H - pt - pb);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const area = `${line}L${x(pts.length - 1)},${y(0)}L${x(0)},${y(0)}Z`;
  const hl = s('line', { class: 'hover-line', y1: pt, y2: H - pb, visibility: 'hidden' });
  const dot = s('circle', { class: 'dot', r: 4.5, visibility: 'hidden' });
  const svg = s('svg', { class: 'spark', viewBox: `0 0 ${W} ${H}` },
    s('defs', null, s('linearGradient', { id: 'sparkGrad', x1: 0, x2: 0, y1: 0, y2: 1 }, s('stop', { offset: '0%', 'stop-color': '#338ced', 'stop-opacity': '.28' }), s('stop', { offset: '100%', 'stop-color': '#338ced', 'stop-opacity': '0' }))),
    [0, 5, 10].map((v) => [s('line', { class: 'grid-l', x1: pl, x2: W - pr, y1: y(v), y2: y(v) }), s('text', { class: 'ax', x: 0, y: y(v) + 4 }, String(v))]).flat(),
    s('path', { class: 'area', d: area }), s('path', { class: 'line', d: line, 'vector-effect': 'non-scaling-stroke' }), hl, dot,
    s('text', { class: 'ax', x: pl, y: H - 4 }, date(pts[0].t, false)), s('text', { class: 'ax', x: W - pr, y: H - 4, 'text-anchor': 'end' }, date(pts.at(-1).t, false)));
  const hit = s('rect', { x: pl, y: 0, width: W - pl - pr, height: H, fill: 'transparent' });
  svg.append(hit);
  hit.addEventListener('mousemove', (e) => {
    const r = svg.getBoundingClientRect();
    const rx = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(pts.length - 1, Math.round(((rx - pl) / (W - pl - pr)) * (pts.length - 1))));
    hl.setAttribute('x1', x(i)); hl.setAttribute('x2', x(i)); hl.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(pts[i].v)); dot.setAttribute('visibility', 'visible');
    tip(e, `<b>${num(pts[i].v, 2)}</b> ${T('из', 'of')} 10<div class="tt-sub">${esc(date(pts[i].t))}</div>`);
  });
  hit.addEventListener('mouseleave', (e) => { hl.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); tip(e, null); });
  return svg;
}
