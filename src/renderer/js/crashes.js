// Сбои: склейка событий одного сбоя и отметки «это я выключил ПК»
import { arr } from './ui.js';

const GAP = 10 * 60 * 1000; // события одного сбоя (41 + 6008 + 1001) идут в пределах нескольких минут

// events: [{ time, kind: 'kp41' | 'unexpected' | 'bugcheck', bugcheck }] -> инциденты, новые первыми
export function groupCrashes(events) {
  const ev = arr(events).map((e) => ({ ...e, ts: new Date(e.time).getTime() })).sort((a, b) => b.ts - a.ts);
  const out = [];
  for (const e of ev) {
    let inc = out.find((x) => Math.abs(x.ts - e.ts) < GAP);
    if (!inc) { inc = { ts: e.ts, time: e.time, events: [] }; out.push(inc); }
    inc.events.push(e);
  }
  for (const inc of out) {
    const bc = inc.events.find((e) => e.kind === 'bugcheck');
    const kp = inc.events.find((e) => e.kind === 'kp41');
    inc.code = bc?.bugcheck || (kp && kp.bugcheck !== '0x0' ? kp.bugcheck : null);
    inc.kind = inc.code ? 'bsod' : 'hard';
  }
  return out;
}

// Отметки хранятся в history.json (ключ manualOff) как время инцидента; старше 90 дней не нужны
const marks = (ctx) => arr(ctx.store.history.manualOff);

export function isManual(ctx, ts) {
  return marks(ctx).some((t) => Math.abs(new Date(t).getTime() - ts) < GAP);
}

export function setManual(ctx, inc, on) {
  const keep = marks(ctx).filter((t) => Math.abs(new Date(t).getTime() - inc.ts) >= GAP && Date.now() - new Date(t).getTime() < 91 * 864e5);
  if (on) keep.push(inc.time);
  ctx.saveHistory('manualOff', keep);
}

// инцидент, который считается проблемой: всё, кроме аварийных выключений, отмеченных как ручные
export const counts = (ctx, inc) => !(inc.kind === 'hard' && isManual(ctx, inc.ts));
