// Автообновление из GitHub Releases (electron-updater, установщик NSIS).
// Установленная копия проверяет обновления при запуске и раз в сутки, качает их в фоне
// и ставит при выходе или по кнопке «Перезапустить и обновить».
// Портативная версия и запуск из исходников (npm start) не обновляются.
const { app, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

const DAY = 24 * 60 * 60 * 1000;
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function readSettings() {
  try { return { autoUpdate: true, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch { return { autoUpdate: true }; }
}
function writeSettings(s) {
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify(s, null, 2), 'utf8');
}

// state: disabled | idle | checking | latest | available | downloading | ready | error
let state = { state: 'idle', version: null, percent: 0, error: null, checkedAt: null };
let updater = null;
let timer = null;
let getWin = () => null;

function supported() {
  if (!app.isPackaged) return 'dev';
  if (process.env.PORTABLE_EXECUTABLE_DIR) return 'portable';
  return null;
}

function set(patch) {
  state = { ...state, ...patch };
  const w = getWin();
  if (w && !w.isDestroyed()) w.webContents.send('update:state', status());
}

function status() {
  return { ...state, supported: !supported(), reason: supported(), auto: readSettings().autoUpdate, current: app.getVersion() };
}

async function check() {
  if (!updater || ['checking', 'downloading', 'ready'].includes(state.state)) return status();
  try {
    await updater.checkForUpdates();
  } catch (e) {
    set({ state: 'error', error: String(e.message || e).split('\n')[0] });
  }
  return status();
}

function schedule() {
  clearInterval(timer);
  timer = null;
  if (!updater || !readSettings().autoUpdate) return;
  setTimeout(check, 15000); // не мешаем первому сканированию «Обзора»
  timer = setInterval(check, DAY);
}

function init(winGetter) {
  getWin = winGetter;

  ipcMain.handle('update:status', () => status());
  ipcMain.handle('update:check', () => check());
  ipcMain.handle('update:install', () => {
    if (state.state === 'ready') setImmediate(() => updater.quitAndInstall(true, true));
    return state.state === 'ready';
  });
  ipcMain.handle('update:setAuto', (e, on) => {
    writeSettings({ ...readSettings(), autoUpdate: !!on });
    schedule();
    set({});
    return status();
  });

  if (supported()) { state.state = 'disabled'; return; }

  const { autoUpdater } = require('electron-updater');
  updater = autoUpdater;
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.on('checking-for-update', () => set({ state: 'checking', error: null }));
  updater.on('update-not-available', () => set({ state: 'latest', checkedAt: new Date().toISOString() }));
  updater.on('update-available', (i) => set({ state: 'downloading', version: i.version, percent: 0, checkedAt: new Date().toISOString() }));
  updater.on('download-progress', (p) => set({ state: 'downloading', percent: Math.round(p.percent) }));
  updater.on('update-downloaded', (i) => set({ state: 'ready', version: i.version, percent: 100 }));
  updater.on('error', (e) => set({ state: 'error', error: String(e.message || e).split('\n')[0] }));
  schedule();
}

module.exports = { init, readSettings, writeSettings };
