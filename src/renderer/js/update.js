import { h, btn, modal, toggle, toast, ago } from './ui.js';
import { icon } from './icons.js';

export const REPO_URL = 'https://github.com/vladimirbahmetyev/PC-Doctor';

let st = null;
let box, verEl, aboutBody;

const REASON = {
  dev: 'Запуск из исходников (npm start) не обновляется.',
  portable: 'Портативная версия не обновляется сама: скачайте новую со страницы релизов.',
};

function stateText(s) {
  switch (s.state) {
    case 'checking': return 'Проверяю обновления…';
    case 'latest': return `Установлена последняя версия${s.checkedAt ? ` · проверено ${ago(s.checkedAt)}` : ''}`;
    case 'downloading': return `Скачиваю версию ${s.version}… ${s.percent || 0}%`;
    case 'ready': return `Версия ${s.version} скачана и установится при выходе`;
    case 'error': return `Не удалось проверить: ${s.error}`;
    default: return s.supported ? 'Обновления ещё не проверялись' : REASON[s.reason] || '';
  }
}

// Плашка в боковой панели: только когда что-то происходит
function renderBox() {
  if (!box || !st) return;
  box.replaceChildren();
  box.hidden = !['downloading', 'ready'].includes(st.state);
  if (st.state === 'downloading') {
    box.append(h('div', { class: 'update-t' }, icon('download'), h('span', null, `Обновление ${st.version}`)),
      h('div', { class: 'meter', style: { height: '4px' } }, h('div', { class: 'meter-fill fill-accent', style: { width: `${st.percent || 0}%` } })));
  } else if (st.state === 'ready') {
    box.append(h('div', { class: 'update-t' }, icon('sparkle'), h('span', null, `Версия ${st.version} готова`)),
      btn('Перезапустить и обновить', install, { kind: 'primary', iconName: 'refresh', small: true }));
  }
}

function renderAbout() {
  if (!aboutBody || !st) return;
  aboutBody.replaceChildren(...[
    h('div', { class: 'about-ver' }, h('b', null, `PC Doctor ${st.current}`), h('span', { class: 'muted' }, stateText(st))),
    st.supported && h('label', { class: 'about-row' }, h('span', null, 'Обновлять автоматически'),
      toggle(st.auto, async (on) => { st = await window.api.update.setAuto(on); renderAbout(); })),
    st.supported && h('p', { class: 'muted small' }, 'Раз в сутки программа проверяет GitHub Releases, скачивает новую версию в фоне и ставит её при выходе.'),
    h('div', { class: 'about-actions' },
      st.supported && st.state !== 'ready' && btn('Проверить обновления', check, { iconName: 'refresh', disabled: ['checking', 'downloading'].includes(st.state) }),
      st.state === 'ready' && btn('Перезапустить и обновить', install, { kind: 'primary', iconName: 'refresh' }),
      btn('Страница проекта', () => window.api.reveal(REPO_URL), { kind: 'ghost', iconName: 'external' })),
  ].filter(Boolean)); // replaceChildren выводит false как текст
}

function update(s) {
  const prev = st?.state;
  st = s;
  renderBox();
  renderAbout();
  if (verEl) verEl.classList.toggle('has-update', s.state === 'ready');
  if (s.state === 'ready' && prev !== 'ready') toast(`Скачана версия ${s.version}. Она установится при выходе.`, 'good', 6000);
}

async function check() {
  update({ ...st, state: 'checking' });
  update(await window.api.update.check());
}

async function install() {
  if (!(await window.api.update.install())) toast('Обновление ещё не скачано', 'warning');
}

export function about() {
  aboutBody = h('div', { class: 'about' });
  renderAbout();
  modal('О программе', aboutBody, { onClose: () => { aboutBody = null; } });
}

// Встраивает плашку обновления и номер версии в подвал боковой панели
export async function mountUpdates(foot) {
  box = h('div', { class: 'update-box', hidden: true });
  verEl = h('button', { class: 'ver', onclick: about, title: 'О программе и обновления' }, `PC Doctor ${(await window.api.info()).version}`);
  foot.append(box, verEl);
  window.api.update.onState(update);
  update(await window.api.update.status());
}
