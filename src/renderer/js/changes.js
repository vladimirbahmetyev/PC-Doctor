// Что менялось на ПК (incidents.ps1 -> changes) и что из этого было перед сбоями
import { T } from './i18n.js';
import { arr, clean } from './ui.js';
import { DEVICE_CLASSES } from './knowledge.js';

const DAY = 864e5;
export const BEFORE_DAYS = 7; // сколько дней до сбоя смотреть
const QUIET_DAYS = 14;        // столько дней без сбоев отделяют одну серию от другой

export const CHANGE = {
  // порядок = порядок строк на шкале; соседние цвета различимы и при дальтонизме
  windows: { label: T('Обновления Windows', 'Windows updates'), color: '#199e70', icon: 'download' },
  driver: { label: T('Драйверы', 'Drivers'), color: '#3987e5', icon: 'box' },
  app: { label: T('Программы', 'Programs'), color: '#d55181', icon: 'layers' },
};

// INF пишут одного и того же производителя по-разному: «Advanced Micro Devices, Inc», «... Inc.»
function vendor(p) {
  const s = clean(p || '').trim();
  if (/^(advanced micro devices|amd\b|ati\b)/i.test(s)) return 'AMD';
  if (/^nvidia/i.test(s)) return 'NVIDIA';
  if (/^intel/i.test(s)) return 'Intel';
  if (/^realtek/i.test(s)) return 'Realtek';
  if (/^mediatek/i.test(s)) return 'MediaTek';
  if (/^asus/i.test(s)) return 'ASUS';
  return s.replace(/,?\s*(inc|corp|corporation|ltd|llc|co)\.?$/i, '');
}
// 32.0.16.2147 -> 621.47: так версию называет сама NVIDIA
function driverVer(v, x) {
  if (x !== 'NVIDIA') return v || '';
  const m = /(\d)\.(\d{4})$/.exec(v || '');
  return m ? `${m[1]}${m[2].slice(0, 2)}.${m[2].slice(2)}` : v || '';
}

// Сырые записи -> события, новые первыми. Пакеты одного установщика (драйвер AMD — десяток INF) и
// программы одного дня склеиваются в одно событие.
export function groupChanges(list) {
  const out = [];
  for (const c of arr(list).map((x) => ({ ...x, ts: new Date(x.time).getTime() })).sort((a, b) => a.ts - b.ts)) {
    if (c.kind === 'driver') {
      const v = vendor(c.provider);
      let g = out.find((x) => x.vendor === v && Math.abs(c.ts - x.last) < 30 * 60e3);
      if (!g) { g = { ts: c.ts, kind: 'driver', vendor: v, parts: [] }; out.push(g); }
      g.last = c.ts; g.parts.push(c);
    } else if (c.kind === 'app') {
      let g = out.find((x) => x.kind === 'app' && x.day && x.ts === c.ts);
      if (!g) { g = { ts: c.ts, kind: 'app', day: true, parts: [] }; out.push(g); }
      g.parts.push(c);
    } else if (c.kind === 'kernel') {
      if (out.some((x) => x.kernel && x.title === c.name && c.ts - x.ts < DAY)) continue; // несколько драйверов одной программы
      out.push({ ts: c.ts, kind: 'driver', kernel: true, title: c.name, sub: T(`Программа впервые загрузила свой драйвер ядра ${c.file}`, `The program loaded its kernel driver ${c.file} for the first time`), parts: [c] });
    } else out.push({ ts: c.ts, kind: 'windows', title: clean(c.name), sub: T('Обновление Windows', 'Windows update'), parts: [c] });
  }
  for (const g of out) {
    if (g.vendor) {
      const gpu = g.parts.find((p) => p.cls === 'Display');
      g.display = !!gpu;
      const cls = [...new Set(g.parts.map((p) => p.cls).filter((x) => x && !/^(SoftwareComponent|Extension)$/.test(x)))].map((x) => DEVICE_CLASSES[x] || x);
      g.title = gpu ? T(`Видеодрайвер ${g.vendor} ${driverVer(gpu.ver, g.vendor)}`, `${g.vendor} graphics driver ${driverVer(gpu.ver, g.vendor)}`)
        : T(`Драйвер ${g.vendor} ${g.parts.length === 1 ? g.parts[0].ver || '' : ''}`, `${g.vendor} driver ${g.parts.length === 1 ? g.parts[0].ver || '' : ''}`).trim();
      g.sub = [cls.join(', '), g.parts.length > 1 ? T(`пакетов: ${g.parts.length}`, `${g.parts.length} packages`) : g.parts[0].name].filter(Boolean).join(' · ');
    } else if (g.kind === 'app') {
      const names = g.parts.map((p) => clean(p.name));
      g.title = names.slice(0, 3).join(', ') + (names.length > 3 ? T(` и ещё ${names.length - 3}`, ` and ${names.length - 3} more`) : '');
      g.sub = T('Программы: установка или обновление', 'Programs: installed or updated');
      g.names = names;
    }
  }
  return out.sort((a, b) => b.ts - a.ts);
}

// Коды, в которых участвует видеодрайвер
export const isGpuCode = (code) => /^0x(113|116|117|119|10E|141|142|193|1A8|EA)$/i.test(code || '');

// Изменения за BEFORE_DAYS до момента ts: сначала подходящие к коду, потом ближайшие.
// У программ известен только день: в день сбоя непонятно, до него или после (sameDay)
export function before(changes, ts, code) {
  const startOfDay = new Date(ts).setHours(0, 0, 0, 0);
  return changes.filter((c) => c.ts <= ts && c.ts >= (c.day ? startOfDay : ts) - BEFORE_DAYS * DAY)
    .map((c) => ({ ...c, fits: !!c.display && isGpuCode(code), sameDay: !!c.day && c.ts === startOfDay }))
    .sort((a, b) => b.fits - a.fits || (a.kind === 'app') - (b.kind === 'app') || b.ts - a.ts);
}

// Последняя серия сбоев: с какого началась и сколько перед ним было тихо.
// quiet = null — журнал не хранит достаточно, чтобы сказать, что раньше сбоев не было
export function lastSeries(incs, logFrom) {
  const a = incs.filter((x) => !x.manual).sort((x, y) => x.ts - y.ts);
  if (!a.length) return null;
  let i = a.length - 1;
  while (i > 0 && a[i].ts - a[i - 1].ts < QUIET_DAYS * DAY) i--;
  const from = i > 0 ? a[i - 1].ts : new Date(logFrom).getTime();
  const quiet = Math.floor((a[i].ts - from) / DAY);
  return { first: a[i], list: a.slice(i), quiet: quiet >= QUIET_DAYS ? quiet : null, sinceLog: i === 0 };
}
