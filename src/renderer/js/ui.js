import { icon } from './icons.js';
import { T, LOCALE, plural } from './i18n.js';

export { plural };

// ---------- tiny DOM helper ----------
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
      else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'html') el.innerHTML = v;
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}
export const svgNS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(svgNS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) el.setAttribute(k, v);
  for (const c of kids.flat()) if (c) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
export const clear = (el) => { while (el.firstChild) el.firstChild.remove(); return el; };

// ---------- formatting ----------
const nf1 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
export const num = (n, d = 0) => (d ? new Intl.NumberFormat(LOCALE, { maximumFractionDigits: d }) : nf0).format(n ?? 0);
export function bytes(b) {
  if (b == null || isNaN(b)) return '—';
  const u = T(['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'], ['B', 'KB', 'MB', 'GB', 'TB']);
  let i = 0; let v = Math.abs(b);
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v >= 100 || i === 0 ? nf0.format(v) : nf1.format(v)} ${u[i]}`;
}
export const clean = (s) => (s || '').replace(/[\u200e\u200f]/g, '');
export function date(iso, withTime = true) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return clean(iso);
  return d.toLocaleString(LOCALE, withTime ? { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: '2-digit', year: 'numeric' });
}
export function ago(iso) {
  if (!iso) return '';
  const diff = (Date.now() - new Date(iso)) / 1000;
  if (diff < 60) return T('только что', 'just now');
  if (diff < 3600) return T(`${Math.round(diff / 60)} мин назад`, `${Math.round(diff / 60)} min ago`);
  if (diff < 86400) return T(`${Math.round(diff / 3600)} ч назад`, `${Math.round(diff / 3600)} h ago`);
  const d = Math.round(diff / 86400);
  return T(`${d} ${plural(d, ['день', 'дня', 'дней'])} назад`, `${d} ${plural(d, null, ['day', 'days'])} ago`);
}
export function duration(sec) {
  const d = Math.floor(sec / 86400), hh = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  if (d) return T(`${d} д ${hh} ч`, `${d} d ${hh} h`);
  if (hh) return T(`${hh} ч ${m} мин`, `${hh} h ${m} min`);
  return T(`${m} мин`, `${m} min`);
}
// countLabel(3, ['файл', 'файла', 'файлов'], ['file', 'files']) -> «3 файла» / «3 files»
export const countLabel = (n, ru, en) => `${num(n)} ${plural(n, ru, en)}`;
export const arr = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);

// ---------- components ----------
export function card(title, opts = {}, ...body) {
  const { sub, actions, cls, iconName, id } = opts;
  return h('section', { class: `card ${cls || ''}`, id },
    title && h('header', { class: 'card-h' },
      iconName && h('span', { class: 'card-ic' }, icon(iconName)),
      h('div', { class: 'card-t' }, h('h3', null, title), sub && h('p', null, sub)),
      actions && h('div', { class: 'card-a' }, actions)),
    ...body);
}

export function btn(label, onClick, { kind = 'secondary', iconName, disabled, title, small, cls } = {}) {
  return h('button', { class: `btn btn-${kind}${small ? ' btn-sm' : ''}${cls ? ' ' + cls : ''}`, onclick: onClick, disabled, title },
    iconName && icon(iconName), label && h('span', null, label));
}

export function badge(text, tone = 'neutral', iconName) {
  return h('span', { class: `badge tone-${tone}` }, iconName && icon(iconName), text);
}

// status: good | warning | serious | critical | neutral
export const toneIcon = { good: 'check-circle', warning: 'alert', serious: 'alert', critical: 'x-circle', neutral: 'info', info: 'info' };

export function meter(frac, tone = 'accent', { height = 6 } = {}) {
  const f = Math.max(0, Math.min(1, frac || 0));
  return h('div', { class: 'meter', style: { height: `${height}px` } }, h('div', { class: `meter-fill fill-${tone}`, style: { width: `${(f * 100).toFixed(1)}%` } }));
}

export function ring(frac, { size = 140, stroke = 12, tone = 'good', label, sub } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, frac));
  const svg = s('svg', { width: size, height: size, viewBox: `0 0 ${size} ${size}`, class: 'ring' },
    s('circle', { cx: size / 2, cy: size / 2, r, class: 'ring-track', 'stroke-width': stroke, fill: 'none' }),
    s('circle', { cx: size / 2, cy: size / 2, r, class: `ring-val stroke-${tone}`, 'stroke-width': stroke, fill: 'none', 'stroke-linecap': 'round',
      'stroke-dasharray': `${c} ${c}`, 'stroke-dashoffset': c, transform: `rotate(-90 ${size / 2} ${size / 2})` }));
  requestAnimationFrame(() => requestAnimationFrame(() => svg.lastChild.setAttribute('stroke-dashoffset', c * (1 - f))));
  return h('div', { class: 'ring-wrap', style: { width: `${size}px`, height: `${size}px` } }, svg,
    h('div', { class: 'ring-center' }, h('div', { class: 'ring-label' }, label), sub && h('div', { class: 'ring-sub' }, sub)));
}

export function empty(text, iconName = 'sparkle', extra) {
  return h('div', { class: 'empty' }, h('div', { class: 'empty-ic' }, icon(iconName)), h('p', null, text), extra);
}

export function loader(text = T('Загрузка…', 'Loading…')) {
  return h('div', { class: 'loader' }, h('div', { class: 'spinner' }), h('span', null, text));
}

export function progressBlock() {
  const label = h('span', { class: 'prog-label' }, T('Запуск…', 'Starting…'));
  const pct = h('span', { class: 'prog-pct' }, '');
  const fill = h('div', { class: 'meter-fill fill-accent' });
  const el = h('div', { class: 'progress-block' }, h('div', { class: 'prog-row' }, h('div', { class: 'spinner sm' }), label, pct), h('div', { class: 'meter indeterminate', style: { height: '4px' } }, fill));
  return {
    el,
    set(text, i, n) {
      label.textContent = text;
      if (n) { el.querySelector('.meter').classList.remove('indeterminate'); fill.style.width = `${(100 * i) / n}%`; pct.textContent = `${i} / ${n}`; }
    },
  };
}

export function table(cols, rows, { empty: emptyText = T('Нет данных', 'No data'), maxHeight, rowClass, onRow } = {}) {
  if (!rows.length) return h('div', { class: 'table-empty' }, emptyText);
  const thead = h('thead', null, h('tr', null, cols.map((c) => h('th', { class: c.cls, style: c.width ? { width: c.width } : null }, c.label))));
  const tbody = h('tbody', null, rows.map((r) => h('tr', { class: rowClass ? rowClass(r) : '', onclick: onRow ? () => onRow(r) : null }, cols.map((c) => {
    const v = c.render ? c.render(r) : r[c.key];
    return h('td', { class: c.cls, title: c.title ? c.title(r) : (typeof v === 'string' && v.length > 40 ? v : null) }, v ?? '—');
  }))));
  return h('div', { class: 'table-wrap', style: maxHeight ? { maxHeight } : null }, h('table', { class: 'tbl' }, thead, tbody));
}

export function tabs(items, onChange, active) {
  const el = h('div', { class: 'tabs' });
  const set = (id) => { el.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.id === id)); onChange(id); };
  for (const it of items) {
    el.append(h('button', { class: `tab${it.id === active ? ' active' : ''}`, 'data-id': it.id, onclick: () => set(it.id) }, it.label,
      it.count != null && h('span', { class: `tab-count ${it.tone ? 'tone-' + it.tone : ''}` }, num(it.count))));
  }
  return el;
}

export function toggle(checked, onChange, { disabled } = {}) {
  const input = h('input', { type: 'checkbox', checked, disabled, onchange: (e) => onChange(e.target.checked) });
  return h('label', { class: 'switch' }, input, h('span', { class: 'slider' }));
}
export function checkbox(checked, onChange, label) {
  return h('label', { class: 'check' }, h('input', { type: 'checkbox', checked, onchange: (e) => onChange(e.target.checked) }), h('span', { class: 'box' }, icon('check')), label && h('span', { class: 'check-l' }, label));
}

// ---------- toasts & modals ----------
export function toast(text, tone = 'info', ms = 4000) {
  const root = document.getElementById('toasts');
  const t = h('div', { class: `toast tone-${tone}` }, icon(toneIcon[tone] || 'info'), h('span', null, text));
  root.append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
}

export function modal(title, body, { actions = [], wide, onClose } = {}) {
  const root = document.getElementById('modals');
  const close = () => { back.classList.add('out'); setTimeout(() => back.remove(), 200); onClose && onClose(); };
  const back = h('div', { class: 'modal-back', onmousedown: (e) => { if (e.target === back) close(); } },
    h('div', { class: `modal${wide ? ' wide' : ''}` },
      h('header', { class: 'modal-h' }, h('h3', null, title), h('button', { class: 'icon-btn', onclick: close, title: T('Закрыть', 'Close') }, icon('x'))),
      h('div', { class: 'modal-b' }, body),
      actions.length ? h('footer', { class: 'modal-f' }, actions.map((a) => btn(a.label, () => a.onClick(close), { kind: a.kind || 'secondary', iconName: a.icon }))) : null));
  root.append(back);
  return { close, el: back };
}

export function confirm(title, text, { ok = T('Продолжить', 'Continue'), kind = 'primary', danger } = {}) {
  return new Promise((resolve) => {
    let done = false;
    modal(title, h('div', { class: 'confirm-text' }, text), {
      onClose: () => { if (!done) resolve(false); },
      actions: [
        { label: T('Отмена', 'Cancel'), onClick: (c) => { done = true; resolve(false); c(); } },
        { label: ok, kind: danger ? 'danger' : kind, onClick: (c) => { done = true; resolve(true); c(); } },
      ],
    });
  });
}

// ---------- tooltip ----------
let tipEl;
export function tip(e, html) {
  if (!tipEl) { tipEl = h('div', { class: 'tooltip' }); document.body.append(tipEl); }
  if (!html) { tipEl.style.opacity = 0; return; }
  tipEl.innerHTML = html;
  tipEl.style.opacity = 1;
  const r = tipEl.getBoundingClientRect();
  let x = e.clientX + 14, y = e.clientY + 14;
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
  if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14;
  tipEl.style.transform = `translate(${x}px, ${y}px)`;
}
export const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- log console ----------
export function logConsole() {
  const el = h('div', { class: 'console' });
  let lastTick = null;
  return {
    el,
    add(line, level = 'info') {
      const stick = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
      if (level === 'tick' && lastTick) { lastTick.textContent = line; }
      else {
        const row = h('div', { class: `cl cl-${level}` }, line);
        el.append(row);
        lastTick = level === 'tick' ? row : null;
        if (el.childElementCount > 2000) el.firstChild.remove();
      }
      if (stick) el.scrollTop = el.scrollHeight;
    },
    text: () => [...el.children].map((c) => c.textContent).join('\n'),
  };
}
