const { app, BrowserWindow, ipcMain, shell, dialog, Tray, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFile } = require('child_process');

const PS_DIR = path.join(__dirname, '..', 'ps').replace('app.asar', 'app.asar.unpacked');
// демо и снимки — со своим профилем: не трогают настройки и историю и не мешают запущенному приложению
if (process.env.PCDOC_DEMO === '1') app.setPath('userData', path.join(app.getPath('temp'), 'pc-doctor-demo'));
const DATA_DIR = path.join(app.getPath('userData'));
const jobs = new Map(); // jobId -> child process
// PCDOC_DEMO=1: no PowerShell, made-up data from demo/data.js (README screenshots)
const DEMO = process.env.PCDOC_DEMO === '1' ? require('../demo/data.js') : null;
let win;
let tray;
let quitting = false; // true, когда выходим по-настоящему (трей, кнопка «Выход», установка обновления)
const ICON = path.join(__dirname, 'assets', 'icon.ico');

function isAdmin() {
  return new Promise((resolve) => execFile('net', ['session'], { windowsHide: true }, (err) => resolve(!err)));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1320, height: 860, minWidth: 1040, minHeight: 680,
    backgroundColor: '#111215',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#c9ccd3', height: 40 },
    show: false,
    icon: ICON,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.on('focus', () => win.flashFrame(false));
  // крестик прячет окно в трей, чтобы не закрыть случайно посреди проверки или очистки
  win.on('close', (e) => {
    if (quitting || process.env.PCDOC_SHOTS) return;
    e.preventDefault();
    win.hide();
    hintTray();
  });
  if (process.env.PCDOC_SHOTS) devShots(process.env.PCDOC_SHOTS);
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

// Dev only (scripts/shots.js): PCDOC_SHOTS="overview:8000,incidents@timeline:3000:<js>" — open each page,
// optionally run encoded JS, wait, save <name or page>.png to PCDOC_SHOT_DIR, then quit
function devShots(spec) {
  const dir = process.env.PCDOC_SHOT_DIR || os.tmpdir();
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') console.log('[renderer]', e.message); });
  win.setResizable(false); // одинаковый размер у всех снимков, даже если окно задели
  win.webContents.once('did-finish-load', async () => {
    for (const part of spec.split(',')) {
      win.unmaximize(); win.setContentSize(1320, 860);
      const [target, ms, js] = part.split(':');
      const [id, name] = target.split('@');
      await win.webContents.executeJavaScript(`window.__ready.then(() => window.__go(${JSON.stringify(id)}))`).catch((e) => console.log('go err', e.message));
      if (js) await win.webContents.executeJavaScript(decodeURIComponent(js)).catch((e) => console.log('js err', e.message));
      await new Promise((r) => setTimeout(r, Number(ms) || 3000));
      await win.webContents.executeJavaScript(`document.getElementById('toasts').replaceChildren()`).catch(() => {});
      await new Promise((r) => setTimeout(r, 150)); // дать кадру перерисоваться без тоста
      const img = await win.webContents.capturePage();
      const file = path.join(dir, `${name || id}.png`);
      fs.writeFileSync(file, img.toPNG());
      console.log('shot', file);
    }
    app.quit();
  });
}

// одно окно на всё: повторный запуск (двойной клик по ярлыку) поднимает уже открытое
if (!app.requestSingleInstanceLock()) app.exit(0);
app.on('second-instance', () => showWindow());

function showWindow() {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}

function quit() { quitting = true; app.quit(); }
app.on('before-quit', () => { quitting = true; }); // и при установке обновления

function createTray() {
  const { readSettings, writeSettings } = require('./updater');
  const ru = uiLang().lang === 'ru';
  tray = new Tray(ICON);
  tray.setToolTip('PC Doctor');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: ru ? 'Открыть PC Doctor' : 'Open PC Doctor', click: showWindow },
    { type: 'checkbox', label: ru ? 'Уведомлять, когда проверка закончилась' : 'Notify when a check finishes', checked: readSettings().notify !== false,
      click: (item) => writeSettings({ ...readSettings(), notify: item.checked }) },
    { type: 'separator' },
    { label: ru ? 'Выход' : 'Exit', click: quit },
  ]));
  tray.on('click', showWindow);
  tray.on('balloon-click', () => { showWindow(); if (balloonPage) win.webContents.send('app:go', balloonPage); });
}

// Проверка закончилась, а окно спрятано или не в фокусе: уведомление из трея, клик открывает раздел.
// Именно balloon, а не Notification: ему не нужен ярлык в меню «Пуск», поэтому работает и в портативной версии
let balloonPage = null;
ipcMain.handle('app:notify', (e, { title, body, page, warn }) => {
  if (!tray || !win || win.isDestroyed() || (win.isVisible() && win.isFocused())) return false;
  if (require('./updater').readSettings().notify === false) return false;
  balloonPage = String(page || '');
  tray.displayBalloon({ iconType: warn ? 'warning' : 'info', title: String(title).slice(0, 60), content: String(body || 'PC Doctor').slice(0, 250) });
  if (win.isVisible()) win.flashFrame(true);
  return true;
});

// один раз за запуск: подсказать, куда делось окно
let hinted = false;
function hintTray() {
  if (hinted || !tray) return;
  hinted = true;
  balloonPage = null;
  const ru = uiLang().lang === 'ru';
  tray.displayBalloon({
    iconType: 'info', title: 'PC Doctor',
    content: ru ? 'Приложение работает в трее. Выход — через меню значка или кнопку «Выход» в окне.'
                : 'PC Doctor keeps running in the tray. Exit from the tray icon menu or the Exit button in the window.',
  });
}

ipcMain.handle('app:quit', () => quit());

app.whenReady().then(() => {
  createWindow();
  if (!process.env.PCDOC_SHOTS) createTray();
  require('./updater').init(() => win);
});
app.on('window-all-closed', () => { for (const p of jobs.values()) killTree(p); app.quit(); });

function killTree(p) {
  try { execFile('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true }); } catch {}
}

// Run a PowerShell script. Each JSON line from it is forwarded to the renderer; other lines become log lines.
ipcMain.handle('ps:run', (e, { jobId, script, args = [] }) => {
  if (DEMO) return DEMO.run(script, args, (msg) => { if (!e.sender.isDestroyed()) e.sender.send('ps:event', { jobId, ...msg }); }, jobId);
  const file = path.join(PS_DIR, script);
  if (!file.startsWith(PS_DIR) || !fs.existsSync(file)) throw new Error('unknown script ' + script);
  const sender = e.sender;
  return new Promise((resolve) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file, ...args.map(String)], { windowsHide: true });
    jobs.set(jobId, child);
    let result = null, buf = '', errBuf = '';
    const send = (msg) => { if (!sender.isDestroyed()) sender.send('ps:event', { jobId, ...msg }); };
    const onLine = (line) => {
      line = line.replace(/\u0000/g, '').replace(/\s+$/, '');
      if (!line.trim()) return;
      if (line.startsWith('{"') ) {
        try {
          const m = JSON.parse(line);
          if (m.t === 'result') { result = m.data; return; }
          send(m); return;
        } catch { /* fallthrough: treat as text */ }
      }
      send({ t: 'log', line, level: /%/.test(line) ? 'tick' : 'info' });
    };
    child.stdout.on('data', (d) => {
      buf += d.toString('utf8');
      const parts = buf.split(/\r\n|\n|\r/);
      buf = parts.pop();
      parts.forEach(onLine);
    });
    child.stderr.on('data', (d) => { errBuf += d.toString('utf8'); });
    child.on('close', (code) => {
      if (buf) onLine(buf);
      jobs.delete(jobId);
      resolve({ ok: result !== null, code, data: result, stderr: errBuf.slice(-4000), cancelled: child.__cancelled === true });
    });
  });
});

ipcMain.handle('ps:cancel', (e, jobId) => {
  if (DEMO) DEMO.cancel(jobId);
  const p = jobs.get(jobId);
  if (p) { p.__cancelled = true; killTree(p); }
  return true;
});

// Язык интерфейса: по языку отображения Windows, PCDOC_LANG=ru|en переопределяет
function uiLang() {
  const pref = process.env.PCDOC_LANG || app.getPreferredSystemLanguages()[0] || app.getLocale();
  return { lang: /^ru/i.test(pref) ? 'ru' : 'en', locale: app.getSystemLocale() || 'en-US' };
}
ipcMain.on('app:lang', (e) => { e.returnValue = uiLang(); });

ipcMain.handle('app:info', async () => ({ admin: DEMO ? true : await isAdmin(), demo: !!DEMO, version: app.getVersion(), dataDir: DATA_DIR, packaged: app.isPackaged }));

ipcMain.handle('app:relaunchAdmin', async () => {
  const exe = process.execPath;
  const args = app.isPackaged ? process.argv.slice(1) : [app.getAppPath()];
  const argList = args.length ? `-ArgumentList ${args.map((a) => `'${a.replace(/'/g, "''")}'`).join(',')}` : '';
  const cmd = `Start-Process -FilePath '${exe.replace(/'/g, "''")}' ${argList} -Verb RunAs`;
  // отпустить блокировку одного экземпляра, иначе копия с правами админа увидит нас и закроется
  app.releaseSingleInstanceLock();
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-Command', cmd], { windowsHide: true }, (err) => {
      if (err) { app.requestSingleInstanceLock(); return resolve(false); } // user pressed "No" in UAC
      resolve(true);
      setTimeout(quit, 300);
    });
  });
});

ipcMain.handle('app:writeTemp', (e, { name, content }) => {
  const dir = path.join(os.tmpdir(), 'pc-doctor');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, path.basename(name));
  fs.writeFileSync(file, content, 'utf8');
  return file;
});

ipcMain.handle('app:saveReport', async (e, { defaultName, content }) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('desktop'), defaultName), filters: [{ name: uiLang().lang === 'ru' ? 'Отчёт' : 'Report', extensions: [path.extname(defaultName).slice(1) || 'txt'] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, content, 'utf8');
  return r.filePath;
});

// History: keep last results of each scan to compare over time
const histFile = () => path.join(DATA_DIR, 'history.json');
ipcMain.handle('hist:get', () => { if (DEMO) return {}; try { return JSON.parse(fs.readFileSync(histFile(), 'utf8')); } catch { return {}; } });
ipcMain.handle('hist:set', (e, data) => { if (DEMO) return true; fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(histFile(), JSON.stringify(data), 'utf8'); return true; });

ipcMain.handle('shell:open', (e, target) => {
  if (typeof target !== 'string') return false;
  if (/^https?:\/\//.test(target)) return shell.openExternal(target);
  if (fs.existsSync(target)) { shell.showItemInFolder(target); return true; }
  return false;
});
ipcMain.handle('shell:openPath', (e, target) => (typeof target === 'string' && fs.existsSync(target) ? shell.openPath(target) : false));
ipcMain.handle('shell:sys', (e, which) => {
  const map = { devmgmt: ['mmc.exe', ['devmgmt.msc']], reliability: ['perfmon.exe', ['/rel']], apps: ['explorer.exe', ['ms-settings:appsfeatures']], restore: ['rstrui.exe', []], startup: ['explorer.exe', ['ms-settings:startupapps']], taskmgr: ['taskmgr.exe', []] };
  const m = map[which]; if (!m) return false;
  spawn(m[0], m[1], { detached: true, stdio: 'ignore' }).unref();
  return true;
});
