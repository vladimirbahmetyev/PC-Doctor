const { contextBridge, ipcRenderer } = require('electron');

const listeners = new Map();
ipcRenderer.on('ps:event', (_e, msg) => { const fn = listeners.get(msg.jobId); if (fn) fn(msg); });

let seq = 0;
contextBridge.exposeInMainWorld('api', {
  lang: ipcRenderer.sendSync('app:lang'), // { lang: 'ru' | 'en', locale }
  // run(script, args, onEvent) -> { promise, cancel }
  run(script, args = [], onEvent) {
    const jobId = `j${Date.now()}_${++seq}`;
    if (onEvent) listeners.set(jobId, onEvent);
    const promise = ipcRenderer.invoke('ps:run', { jobId, script, args }).finally(() => listeners.delete(jobId));
    return { promise, cancel: () => ipcRenderer.invoke('ps:cancel', jobId) };
  },
  info: () => ipcRenderer.invoke('app:info'),
  relaunchAdmin: () => ipcRenderer.invoke('app:relaunchAdmin'),
  quit: () => ipcRenderer.invoke('app:quit'),
  notify: (n) => ipcRenderer.invoke('app:notify', n), // { title, body, page, warn }; показывается, только если окно не в фокусе
  onGo: (fn) => ipcRenderer.on('app:go', (_e, page) => fn(page)),
  writeTemp: (name, content) => ipcRenderer.invoke('app:writeTemp', { name, content }),
  saveReport: (defaultName, content) => ipcRenderer.invoke('app:saveReport', { defaultName, content }),
  histGet: () => ipcRenderer.invoke('hist:get'),
  histSet: (d) => ipcRenderer.invoke('hist:set', d),
  reveal: (p) => ipcRenderer.invoke('shell:open', p),
  openPath: (p) => ipcRenderer.invoke('shell:openPath', p),
  sys: (w) => ipcRenderer.invoke('shell:sys', w),
  update: {
    status: () => ipcRenderer.invoke('update:status'),
    check: () => ipcRenderer.invoke('update:check'),
    install: () => ipcRenderer.invoke('update:install'),
    setAuto: (on) => ipcRenderer.invoke('update:setAuto', on),
    onState: (fn) => ipcRenderer.on('update:state', (_e, st) => fn(st)),
  },
});
