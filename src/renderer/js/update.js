import { h, btn, modal, toggle, toast, ago } from './ui.js';
import { icon } from './icons.js';
import { T } from './i18n.js';

export const REPO_URL = 'https://github.com/vladimirbahmetyev/PC-Doctor';

let st = null;
let box, verEl, aboutBody;

const REASON = {
  dev: T('Запуск из исходников (npm start) не обновляется.', 'A copy run from source (npm start) does not update.'),
  portable: T('Портативная версия не обновляется сама: скачайте новую со страницы релизов.', 'The portable version does not update itself: download a new one from the releases page.'),
};

function stateText(s) {
  switch (s.state) {
    case 'checking': return T('Проверяю обновления…', 'Checking for updates…');
    case 'latest': return T('Установлена последняя версия', 'You have the latest version') + (s.checkedAt ? ` · ${T('проверено', 'checked')} ${ago(s.checkedAt)}` : '');
    case 'downloading': return T(`Скачиваю версию ${s.version}…`, `Downloading version ${s.version}…`) + ` ${s.percent || 0}%`;
    case 'ready': return T(`Версия ${s.version} скачана и установится при выходе`, `Version ${s.version} is downloaded and installs on exit`);
    case 'error': return T('Не удалось проверить: ', 'Update check failed: ') + s.error;
    default: return s.supported ? T('Обновления ещё не проверялись', 'Not checked for updates yet') : REASON[s.reason] || '';
  }
}

// Плашка в боковой панели: только когда что-то происходит
function renderBox() {
  if (!box || !st) return;
  box.replaceChildren();
  box.hidden = !['downloading', 'ready'].includes(st.state);
  if (st.state === 'downloading') {
    box.append(h('div', { class: 'update-t' }, icon('download'), h('span', null, T(`Обновление ${st.version}`, `Update ${st.version}`))),
      h('div', { class: 'meter', style: { height: '4px' } }, h('div', { class: 'meter-fill fill-accent', style: { width: `${st.percent || 0}%` } })));
  } else if (st.state === 'ready') {
    box.append(h('div', { class: 'update-t' }, icon('sparkle'), h('span', null, T(`Версия ${st.version} готова`, `Version ${st.version} is ready`))),
      btn(T('Перезапустить и обновить', 'Restart and update'), install, { kind: 'primary', iconName: 'refresh', small: true }));
  }
}

function renderAbout() {
  if (!aboutBody || !st) return;
  aboutBody.replaceChildren(...[
    h('div', { class: 'about-ver' }, h('b', null, `PC Doctor ${st.current}`), h('span', { class: 'muted' }, stateText(st))),
    st.supported && h('label', { class: 'about-row' }, h('span', null, T('Обновлять автоматически', 'Update automatically')),
      toggle(st.auto, async (on) => { st = await window.api.update.setAuto(on); renderAbout(); })),
    st.supported && h('p', { class: 'muted small' }, T('Раз в сутки программа проверяет GitHub Releases, скачивает новую версию в фоне и ставит её при выходе.', 'Once a day the app checks GitHub Releases, downloads a new version in the background and installs it on exit.')),
    h('div', { class: 'about-actions' },
      st.supported && st.state !== 'ready' && btn(T('Проверить обновления', 'Check for updates'), check, { iconName: 'refresh', disabled: ['checking', 'downloading'].includes(st.state) }),
      st.state === 'ready' && btn(T('Перезапустить и обновить', 'Restart and update'), install, { kind: 'primary', iconName: 'refresh' }),
      btn(T('Страница проекта', 'Project page'), () => window.api.reveal(REPO_URL), { kind: 'ghost', iconName: 'external' })),
  ].filter(Boolean)); // replaceChildren выводит false как текст
}

function update(s) {
  const prev = st?.state;
  st = s;
  renderBox();
  renderAbout();
  if (verEl) verEl.classList.toggle('has-update', s.state === 'ready');
  if (s.state === 'ready' && prev !== 'ready') toast(T(`Скачана версия ${s.version}. Она установится при выходе.`, `Version ${s.version} is downloaded. It installs on exit.`), 'good', 6000);
}

async function check() {
  update({ ...st, state: 'checking' });
  update(await window.api.update.check());
}

async function install() {
  if (!(await window.api.update.install())) toast(T('Обновление ещё не скачано', 'The update is not downloaded yet'), 'warning');
}

export function about() {
  aboutBody = h('div', { class: 'about' });
  renderAbout();
  modal(T('О программе', 'About'), aboutBody, { onClose: () => { aboutBody = null; } });
}

// Встраивает плашку обновления и номер версии в подвал боковой панели
export async function mountUpdates(foot) {
  box = h('div', { class: 'update-box', hidden: true });
  verEl = h('button', { class: 'ver', onclick: about, title: T('О программе и обновления', 'About and updates') }, icon('info'), h('span', null, `PC Doctor ${(await window.api.info()).version}`));
  const quit = h('button', { class: 'ver quit', onclick: () => window.api.quit(), title: T('Закрыть PC Doctor полностью (крестик окна только прячет его в трей)', 'Quit PC Doctor (the window close button only hides it to the tray)') },
    icon('power'), h('span', null, T('Выход', 'Exit')));
  foot.append(box, h('div', { class: 'foot-row' }, verEl, quit));
  window.api.update.onState(update);
  update(await window.api.update.status());
}
