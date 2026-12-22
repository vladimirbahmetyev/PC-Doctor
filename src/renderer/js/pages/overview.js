import { h, s, card, btn, badge, meter, ring, bytes, date, duration, num, clear, loader, tip, esc, arr, toneIcon, countLabel } from '../ui.js';
import { icon } from '../icons.js';
import { run } from '../run.js';

let root, ctx, data, loading = false;

export default {
  id: 'overview', title: 'Обзор', icon: 'home',
  mount(el, c) { root = el; ctx = c; load(); },
};

async function load() {
  if (loading) return;
  loading = true;
  clear(root).append(header(), loader('Собираю сведения о системе…'));
  data = await run(ctx, 'overview', 'overview.ps1').promise;
  loading = false;
  render();
}

function header() {
  const hr = new Date().getHours();
  const hello = hr < 5 ? 'Доброй ночи' : hr < 12 ? 'Доброе утро' : hr < 18 ? 'Добрый день' : 'Добрый вечер';
  return h('div', { class: 'page-h' },
    h('div', null, h('h1', null, hello), h('p', null, data ? `${data.computer} · ${data.os.caption.replace('Майкрософт ', '')} ${data.os.version} (сборка ${data.os.build})` : 'Состояние компьютера')),
    h('div', { class: 'actions' }, btn('Обновить', load, { iconName: 'refresh', disabled: loading })));
}

function findings(d) {
  const f = [];
  for (const v of arr(d.volumes)) {
    const p = v.free / v.size;
    if (p < 0.1) f.push({ tone: 'critical', t: `Почти нет места на ${v.letter}:`, d: `Свободно ${bytes(v.free)} из ${bytes(v.size)}`, go: 'space' });
    else if (p < 0.2) f.push({ tone: 'warning', t: `Мало места на ${v.letter}:`, d: `Свободно ${bytes(v.free)} (${Math.round(p * 100)}%)`, go: 'space' });
  }
  for (const pd of arr(d.disks)) {
    if (pd.health && pd.health !== 'Healthy') f.push({ tone: 'critical', t: `Диск «${pd.name}» — ${pd.health}`, d: 'Windows сообщает о проблеме с диском. Сделайте резервную копию.' });
    if (pd.temp && pd.temp >= 70) f.push({ tone: 'warning', t: `Горячий диск: ${pd.temp} °C`, d: pd.name });
    if (pd.wear != null && pd.wear >= 80) f.push({ tone: 'serious', t: `Износ SSD ${pd.wear}%`, d: pd.name });
  }
  const c = d.counts || {};
  if (c.crashes7d) f.push({ tone: 'serious', t: `Аварийные выключения: ${c.crashes7d} за неделю`, d: 'Зависания, синие экраны или пропадание питания', go: 'incidents' });
  if (c.problemDevices) f.push({ tone: 'warning', t: countLabel(c.problemDevices, 'устройство с ошибкой', 'устройства с ошибками', 'устройств с ошибками'), d: 'Подробности — в диагностике', go: 'diag' });
  const st = arr(d.stability).at(-1);
  if (st && st.v < 3) f.push({ tone: 'serious', t: `Низкий индекс стабильности: ${num(st.v, 1)} из 10`, d: 'Много сбоев за последние дни', go: 'incidents' });
  else if (st && st.v < 6) f.push({ tone: 'warning', t: `Индекс стабильности ${num(st.v, 1)} из 10`, d: 'Были сбои приложений или системы', go: 'incidents' });
  const thirdAv = arr(d.av).some((a) => !/defender/i.test(a.name));
  if (!d.defender?.rtp && !thirdAv) f.push({ tone: 'critical', t: 'Защита в реальном времени выключена', d: 'Microsoft Defender не защищает компьютер' });
  if (d.defender?.sig && (Date.now() - new Date(d.defender.sig)) / 864e5 > 7) f.push({ tone: 'warning', t: 'Антивирусные базы устарели', d: `Обновлены ${date(d.defender.sig, false)}` });
  if (c.ghostDevices > 40) f.push({ tone: 'info', t: `${c.ghostDevices} отключённых устройств в системе`, d: 'Остатки старого железа — можно убрать в «Очистке»', go: 'clean' });
  const up = (Date.now() - new Date(d.os.boot)) / 1000;
  if (up > 7 * 86400) f.push({ tone: 'info', t: `Без перезагрузки ${duration(up)}`, d: 'Перезагрузка применит обновления и освободит память' });
  if (d.battery?.health && d.battery.health < 70) f.push({ tone: 'warning', t: `Износ батареи: осталось ${d.battery.health}%`, d: `${d.battery.cycles ?? '?'} циклов` });
  return f;
}

function score(f) {
  const w = { critical: 30, serious: 16, warning: 7, info: 0 };
  const v = Math.max(5, 100 - f.reduce((a, x) => a + (w[x.tone] || 0), 0));
  const tone = v >= 85 ? 'good' : v >= 65 ? 'warning' : v >= 40 ? 'serious' : 'critical';
  const verdict = { good: 'Компьютер в хорошем состоянии', warning: 'Есть пара замечаний', serious: 'Стоит обратить внимание', critical: 'Нужна помощь' }[tone];
  return { v, tone, verdict };
}

function render() {
  clear(root).append(header());
  if (!data) { root.append(h('div', { class: 'card' }, 'Не удалось получить данные.')); return; }
  const d = data;
  const f = findings(d);
  const sc = score(f);
  const glow = { good: 'rgba(10,172,35,.12)', warning: 'rgba(251,179,21,.10)', serious: 'rgba(241,138,89,.12)', critical: 'rgba(220,60,61,.14)' }[sc.tone];

  const hero = h('section', { class: 'card hero', style: { '--hero-glow': glow } },
    ring(sc.v / 100, { size: 150, stroke: 12, tone: sc.tone, label: String(sc.v), sub: 'из 100' }),
    h('div', { class: 'hero-body' },
      h('h2', null, sc.verdict),
      h('p', { class: 'verdict-sub' }, f.filter((x) => x.tone !== 'info').length ? 'Вот что удалось заметить:' : 'Серьёзных проблем не найдено. Несколько полезных наблюдений:'),
      f.length ? h('div', { class: 'findings' }, f.slice(0, 8).map((x) => h('div', { class: `finding${x.go ? ' go' : ''}`, onclick: x.go ? () => ctx.go(x.go) : null },
        h('span', { class: `c-${x.tone === 'info' ? 'accent' : x.tone}` }, icon(toneIcon[x.tone])),
        h('div', { style: { minWidth: 0 } }, h('b', null, x.t), h('span', { class: 'd' }, x.d)))))
        : h('div', { class: 'finding' }, h('span', { class: 'c-good' }, icon('check-circle')), h('div', null, h('b', null, 'Всё отлично'), h('span', { class: 'd' }, 'Диски, защита и стабильность в норме')))));

  const ramUsed = d.ram.total - d.ram.free;
  const mods = arr(d.ram.modules);
  const gpus = arr(d.gpus).filter((g) => !/virtual|remote|basic display|parsec|mirror/i.test(g.name));
  const mainGpu = gpus.find((g) => g.res) || gpus[0] || arr(d.gpus)[0];
  const uptime = (Date.now() - new Date(d.os.boot)) / 1000;
  const expo = mods.length && mods[0].configured > mods[0].speed;

  const tiles = h('div', { class: 'grid g-4' },
    stat('cpu', 'Процессор', h('span', null, `${num(d.cpu.load ?? 0)}%`, h('small', null, 'загрузка')), d.cpu.name, meter((d.cpu.load || 0) / 100, (d.cpu.load || 0) > 85 ? 'warning' : 'accent')),
    stat('memory', 'Память', h('span', null, bytes(ramUsed), h('small', null, `из ${bytes(d.ram.total)}`)), `${mods.length} × ${mods[0]?.gb ?? '?'} ГБ · ${mods[0]?.configured || mods[0]?.speed || '?'} МТ/с${expo ? ' · EXPO/XMP' : ''}`, meter(ramUsed / d.ram.total, ramUsed / d.ram.total > 0.9 ? 'warning' : 'accent')),
    stat('gpu', 'Видеокарта', h('span', { class: 'ellipsis', style: { display: 'block', fontSize: '17px' } }, (mainGpu?.name || '—').replace(/NVIDIA GeForce |AMD Radeon /, '')), mainGpu ? `Драйвер ${mainGpu.driver}${mainGpu.res ? ` · ${mainGpu.res} @ ${mainGpu.hz} Гц` : ''}` : ''),
    stat('clock', 'Работает без перезагрузки', h('span', null, duration(uptime)), `Включён ${date(d.os.boot)}`));

  // volumes
  const vols = card('Диски', { iconName: 'disk', sub: 'Свободное место на разделах', actions: btn('Анализ места', () => ctx.go('space'), { small: true, kind: 'ghost', iconName: 'chevron' }) },
    ...arr(d.volumes).map((v) => {
      const used = (v.size - v.free) / v.size;
      const tone = v.free / v.size < 0.1 ? 'critical' : v.free / v.size < 0.2 ? 'warning' : 'accent';
      return h('div', { class: 'vol' },
        h('div', { class: 'vol-letter' }, v.letter),
        h('div', { class: 'vol-name' }, `${v.label || 'Локальный диск'} (${v.letter}:)`),
        h('div', { class: 'vol-free' }, `${bytes(v.free)} свободно`),
        h('div', { style: { gridColumn: '2 / 4' } }, meter(used, tone, { height: 8 })));
    }),
    h('div', { class: 'section-gap' }),
    h('div', { class: 'stack', style: { gap: '8px' } }, arr(d.disks).map((pd) => h('div', { class: 'pdisk' },
      h('span', { class: pd.health === 'Healthy' ? 'c-good' : 'c-critical' }, icon(pd.health === 'Healthy' ? 'check-circle' : 'x-circle')),
      h('div', { style: { flex: 1, minWidth: 0 } },
        h('div', { class: 'ellipsis', style: { fontWeight: 600 } }, pd.name),
        h('div', { class: 'pdisk-meta' },
          h('span', null, `${pd.media} · ${pd.bus} · ${num(pd.gb)} ГБ`),
          pd.temp != null && h('span', null, `${pd.temp} °C`),
          pd.wear != null && h('span', null, `износ ${pd.wear}%`),
          pd.hours != null && h('span', null, `${num(pd.hours)} ч работы`),
          pd.temp == null && !d.isAdmin && h('span', { class: 'dim' }, 'температура и износ — с правами админа'))),
      badge(pd.health === 'Healthy' ? 'Исправен' : pd.health, pd.health === 'Healthy' ? 'good' : 'critical')))));

  const stab = card('Стабильность системы', { iconName: 'heart', sub: 'Индекс надёжности Windows (10 — без сбоев)', actions: btn('Монитор', () => window.api.sys('reliability'), { small: true, kind: 'ghost', iconName: 'external' }) },
    sparkline(arr(d.stability)));

  const sys = card('Система', { iconName: 'device' },
    h('dl', { class: 'kv' },
      kv('Материнская плата', d.model.board || d.model.model),
      kv('BIOS', `${d.model.bios} от ${date(d.model.biosDate, false)}`),
      kv('Процессор', `${d.cpu.name} · ${d.cpu.cores} ядер / ${d.cpu.threads} потоков`),
      kv('Память', mods.map((m) => `${m.slot}: ${m.vendor} ${m.part} ${m.gb} ГБ`).join('\n') || '—'),
      kv('Видео', arr(d.gpus).map((g) => g.name).join(', ')),
      kv('Secure Boot', d.model.secureBoot ? 'Включён' : 'Выключен'),
      kv('Windows установлена', date(d.os.installed, false)),
      kv('Защита', `${arr(d.av).map((a) => a.name).join(', ') || '—'}${d.defender?.sig ? ` · базы ${date(d.defender.sig, false)}` : ''}`),
      d.battery && kv('Батарея', `${d.battery.charge}% · здоровье ${d.battery.health ?? '?'}% · ${d.battery.cycles ?? '?'} циклов`)));
  sys.querySelectorAll('dd').forEach((dd) => { dd.style.whiteSpace = 'pre-line'; });

  root.append(h('div', { class: 'stack' }, hero, tiles, h('div', { class: 'grid g-2' }, vols, h('div', { class: 'stack' }, stab, sys))));
}

function stat(ic, label, value, sub, extra) {
  return h('section', { class: 'card stat' },
    h('div', { class: 'stat-top' }, h('span', { class: 'card-ic' }, icon(ic)), label),
    h('div', { class: 'stat-v' }, value),
    sub && h('div', { class: 'stat-sub', title: sub }, sub), extra);
}
const kv = (k, v) => [h('dt', null, k), h('dd', null, v)];

function sparkline(pts) {
  if (!pts.length) return h('div', { class: 'table-empty' }, 'Нет данных монитора стабильности');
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
    tip(e, `<b>${num(pts[i].v, 2)}</b> из 10<div class="tt-sub">${esc(date(pts[i].t))}</div>`);
  });
  hit.addEventListener('mouseleave', (e) => { hl.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); tip(e, null); });
  return svg;
}
