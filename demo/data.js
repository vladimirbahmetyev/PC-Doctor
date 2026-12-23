// Демо-режим (PCDOC_DEMO=1): вместо PowerShell — выдуманные данные той же формы, что отдают
// скрипты из ps/. Нужен для скриншотов README и для разработки интерфейса без сканирования.
// Здесь не должно быть ничего с реального компьютера: модели, программы, пути — придуманы.
// Даты считаются от текущего момента, чтобы «3 дня назад» на скриншотах оставалось правдой.
const fs = require('fs');

const NOW = Date.now();
const H = 3600e3, D = 24 * H, GB = 1024 ** 3, MB = 1024 ** 2;
const iso = (ms) => { const d = new Date(ms); return new Date(d - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 19); };
const ago = (days, hours = 0) => iso(NOW - days * D - hours * H);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const USER = 'C:\\Users\\Alex';

// ---------- overview.ps1 ----------
function overview() {
  const stab = [];
  for (let i = 29; i >= 0; i--) {
    let v = 9.2 - (i < 12 ? 0.9 : 0) - (i < 4 ? 2.6 : 0) + Math.sin(i) * 0.25;
    stab.push({ t: ago(i).slice(0, 10) + 'T08:00:00', v: Math.round(Math.max(1, Math.min(10, v)) * 100) / 100 });
  }
  return {
    computer: 'DESKTOP-DEMO', isAdmin: true,
    os: { caption: 'Microsoft Windows 11 Pro', version: '24H2', build: '26100.4061', installed: ago(410), boot: ago(0, 5) },
    model: { vendor: 'Micro-Star International', model: 'MS-7E26', board: 'MSI MAG B650 TOMAHAWK WIFI', bios: '1.A0', biosDate: ago(240), secureBoot: 1 },
    cpu: { name: 'AMD Ryzen 7 7700 8-Core Processor', cores: 8, threads: 16, mhz: 3800, load: 12 },
    ram: { total: 32 * GB, free: 19.4 * GB, modules: [
      { slot: 'DIMM 1', gb: 16, vendor: 'G.Skill', part: 'F5-6000J3038F16G', speed: 4800, configured: 6000 },
      { slot: 'DIMM 2', gb: 16, vendor: 'G.Skill', part: 'F5-6000J3038F16G', speed: 4800, configured: 6000 }] },
    gpus: [{ name: 'NVIDIA GeForce RTX 4070', driver: '32.0.15.6614', driverDate: ago(48), res: '2560x1440', hz: 165 }],
    disks: [
      { id: '0', name: 'WD_BLACK SN850X 1TB', media: 'SSD', bus: 'NVMe', gb: 931, health: 'Healthy', status: 'OK', temp: 41, tempMax: 70, wear: 3, hours: 4120, readErr: 0, writeErr: 0 },
      { id: '1', name: 'Seagate BarraCuda 2TB', media: 'HDD', bus: 'SATA', gb: 1863, health: 'Healthy', status: 'OK', temp: 34, tempMax: null, wear: null, hours: 18650, readErr: 0, writeErr: 0 }],
    volumes: [
      { letter: 'C', label: '', fs: 'NTFS', size: 930 * GB, free: 96 * GB, health: 'Healthy' },
      { letter: 'D', label: 'Data', fs: 'NTFS', size: 1863 * GB, free: 742 * GB, health: 'Healthy' }],
    battery: null,
    stability: stab,
    defender: { rtp: true, quick: ago(1, 3), sig: ago(0, 9) },
    av: [{ name: 'Windows Defender', state: 397568 }],
    counts: { problemDevices: 1 },
    crashes: incidents().events.filter((e) => Date.now() - new Date(e.time) < 30 * D),
  };
}

// ---------- incidents.ps1 ----------
const crashes = [
  { d: 1.2, kind: 'bugcheck', code: '0x116' },
  { d: 3.6, kind: 'kp41' },
  { d: 11.4, kind: 'bugcheck', code: '0x9F' },
  { d: 28.8, kind: 'kp41' },
  { d: 53.1, kind: 'kp41' },
];
function incidents() {
  const events = [];
  for (const c of crashes) {
    const t = NOW - c.d * D;
    const down = new Date(t - 4 * 60e3);
    const downAt = `${down.toLocaleDateString('ru-RU')} ${down.toLocaleTimeString('ru-RU')}`;
    events.push({ time: iso(t), kind: 'kp41', bugcheck: c.code || '0x0', powerButton: 0, sleep: 0 });
    events.push({ time: iso(t + 20e3), kind: 'unexpected', downAt, msg: `The previous system shutdown at ${down.toLocaleTimeString('en-GB')} on ${down.toLocaleDateString('ru-RU')} was unexpected.` });
    if (c.kind === 'bugcheck') events.push({ time: iso(t + 60e3), kind: 'bugcheck', bugcheck: c.code, msg: `The computer has rebooted from a bugcheck. The bugcheck was: ${c.code}. A dump was saved in: C:\\Windows\\Minidump.` });
  }
  const boots = [];
  for (let d = 0; d < 90; d += 0.7 + (d % 3) * 0.3) boots.push(ago(d, 2));
  return {
    isAdmin: true, lastBoot: ago(0, 5), events, boots,
    whea: [{ time: ago(11.4, -0.01), id: 17, level: 'Warning', msg: 'A corrected hardware error has occurred. Component: PCI Express Root Port. Error Source: Advanced Error Reporting (PCI Express)' }],
    hangs: [{ time: ago(2, 6), app: 'explorer.exe' }, { time: ago(19, 3), app: 'chrome.exe' }],
    dumps: dumps(),
    logFrom: ago(90),
    changes: [
      { time: ago(12.6, 3), kind: 'driver', name: 'nv_dispi.inf', provider: 'NVIDIA', cls: 'Display', ver: '32.0.15.6614' },
      { time: ago(12.6, 2.99), kind: 'driver', name: 'nvhda.inf', provider: 'NVIDIA Corporation', cls: 'MEDIA', ver: '1.4.2.6' },
      { time: ago(14.2, 1), kind: 'windows', name: '2026-12 Cumulative Update for Windows 11 Version 24H2 (KB5000001)' },
      { time: ago(16.1, 4), kind: 'kernel', name: 'MSI Afterburner', file: 'RTCore64.sys' },
      { time: ago(15).slice(0, 10) + 'T00:00:00', kind: 'app', name: 'MSI Afterburner 4.6.5', ver: '4.6.5', day: true },
      { time: ago(15).slice(0, 10) + 'T00:00:00', kind: 'app', name: 'Discord', ver: '1.0.9180', day: true },
      { time: ago(41, 2), kind: 'windows', name: '2026-11 Cumulative Update for Windows 11 Version 24H2 (KB5000000)' },
      { time: ago(44, 1), kind: 'driver', name: 'rt640x64.inf', provider: 'Realtek', cls: 'Net', ver: '10.72.524.2026' },
      { time: ago(5).slice(0, 10) + 'T00:00:00', kind: 'app', name: 'Mozilla Firefox', ver: '146.0', day: true },
      { time: ago(62).slice(0, 10) + 'T00:00:00', kind: 'app', name: '7-Zip 25.01', ver: '25.01', day: true },
    ],
  };
}
function dumps() {
  const name = (d) => { const x = new Date(NOW - d * D); const p = (n) => String(n).padStart(2, '0'); return `${p(x.getMonth() + 1)}${p(x.getDate())}${String(x.getFullYear()).slice(2)}-${10000 + Math.round(d * 731)}-01.dmp`; };
  return [
    { path: `C:\\Windows\\Minidump\\${name(1.2)}`, name: name(1.2), time: ago(1.2, -0.02), mb: 2.1, kind: 'mini', code: '0x116', params: ['0xffffd50c1a8e4010', '0xfffff8065e2c1e30', '0x0', '0xd'], note: null },
    { path: `C:\\Windows\\Minidump\\${name(11.4)}`, name: name(11.4), time: ago(11.4, -0.02), mb: 1.8, kind: 'mini', code: '0x9F', params: ['0x3', '0xffffbf0c4a21e060', '0xfffff80719867750', '0xffffbf0c51a3a8a0'], note: null },
    { path: 'C:\\Windows\\LiveKernelReports\\WATCHDOG\\WATCHDOG-20260101-1200.dmp', name: 'WATCHDOG-20260101-1200.dmp', time: ago(6, 4), mb: 412, kind: 'live', code: '0x141', params: [], note: null },
  ];
}

// ---------- timeline.ps1 ----------
function timeline(args) {
  const at = Date.parse(args[args.indexOf('-At') + 1]) || NOW - D;
  const ev = (min, level, provider, id, msg, log = 'System') => ({ time: iso(at + min * 60e3), level, provider, id, msg, log });
  const events = [
    ev(-42, 4, 'Microsoft-Windows-Kernel-Power', 507, 'The system is exiting Modern Standby.'),
    ev(-31, 3, 'Microsoft-Windows-DistributedCOM', 10016, 'The application-specific permission settings do not grant Local Activation permission for the COM Server application.'),
    ev(-18, 2, 'nvlddmkm', 153, 'Display driver nvlddmkm stopped responding and has successfully recovered.'),
    ev(-11, 3, 'Display', 4101, 'Display driver nvlddmkm stopped responding and has successfully recovered.'),
    ev(-6, 2, 'Application Error', 1000, 'Faulting application name: game.exe, version: 1.4.2.0, faulting module name: nvwgf2umx.dll', 'Application'),
    ev(-4.2, 4, 'Microsoft-Windows-Kernel-General', 16, 'The access history in hive \\??\\C:\\Users\\Alex\\NTUSER.DAT was cleared.'),
    ev(0, 4, 'Microsoft-Windows-Kernel-General', 12, 'The operating system started at system time.'),
    ev(0.3, 1, 'Microsoft-Windows-Kernel-Power', 41, 'The system has rebooted without cleanly shutting down first.'),
    ev(0.4, 2, 'EventLog', 6008, 'The previous system shutdown was unexpected.'),
    ev(1.2, 2, 'Microsoft-Windows-WER-SystemErrorReporting', 1001, 'The computer has rebooted from a bugcheck. The bugcheck was: 0x00000116.'),
  ];
  return { at: iso(at), boot: true, lastAlive: iso(at - 4.2 * 60e3), from: iso(at - 180 * 60e3), to: iso(at + 180 * 60e3), events, reliability: [
    { time: iso(at + 2 * 60e3), source: 'Microsoft-Windows-WER-SystemErrorReporting', product: 'Windows', id: 1001, msg: 'Windows stopped working: hardware error (BlueScreen 116)' }] };
}

// ---------- diag.ps1 ----------
function diag() {
  return {
    isAdmin: true, generated: iso(NOW), programs: 74,
    devices: {
      problem: [{ name: 'Bluetooth Device (RFCOMM Protocol TDI)', cls: 'Bluetooth', status: 'Error', code: 43, id: 'BTH\\MS_RFCOMM\\7&1A2B3C4D&0&0' }],
      ghostTotal: 24,
      ghostByClass: [{ cls: 'USB', count: 9 }, { cls: 'AudioEndpoint', count: 6 }, { cls: 'HIDClass', count: 5 }, { cls: 'Monitor', count: 2 }, { cls: 'Net', count: 2 }],
    },
    drivers: { count: 61, list: [
      { oem: 'oem12.inf', orig: 'nv_dispig.inf', provider: 'NVIDIA', cls: 'Display', ver: '32.0.15.6614', date: ago(48) },
      { oem: 'oem7.inf', orig: 'nv_dispig.inf', provider: 'NVIDIA', cls: 'Display', ver: '32.0.15.6094', date: ago(160) },
      { oem: 'oem31.inf', orig: 'rtwlane.inf', provider: 'Realtek Semiconductor Corp.', cls: 'Net', ver: '6001.16.150.0', date: ago(300) },
      { oem: 'oem44.inf', orig: 'amdgpio2.inf', provider: 'Advanced Micro Devices, Inc', cls: 'System', ver: '2.2.0.130', date: ago(520) }] },
    syslog: { total: 412, groups: [
      { provider: 'Microsoft-Windows-DistributedCOM', id: 10016, count: 188, last: ago(0, 1), msg: 'The application-specific permission settings do not grant Local Activation permission for the COM Server application.' },
      { provider: 'nvlddmkm', id: 153, count: 14, last: ago(1, 2), msg: 'Display driver nvlddmkm stopped responding and has successfully recovered.' },
      { provider: 'Microsoft-Windows-WHEA-Logger', id: 17, count: 3, last: ago(11, 9), msg: 'A corrected hardware error has occurred. Component: PCI Express Root Port.' },
      { provider: 'disk', id: 153, count: 2, last: ago(17, 4), msg: 'The IO operation at logical block address 0x2a1c0 for Disk 1 was retried.' },
      { provider: 'Service Control Manager', id: 7000, count: 6, last: ago(3, 1), msg: 'The Example Updater Service service failed to start due to the following error: The system cannot find the file specified.' },
      { provider: 'Microsoft-Windows-Time-Service', id: 129, count: 4, last: ago(6), msg: 'NtpClient was unable to set a domain peer to use as a time source.' }] },
    crashes: { throttling: 0, events: incidents().events.filter((e) => e.kind !== 'kp41').map((e) => ({ time: e.time, provider: e.kind === 'bugcheck' ? 'Microsoft-Windows-WER-SystemErrorReporting' : 'EventLog', id: e.kind === 'bugcheck' ? 1001 : 6008, bugcheck: e.bugcheck || null, msg: e.msg }))
      .concat(crashes.map((c) => ({ time: ago(c.d), provider: 'Microsoft-Windows-Kernel-Power', id: 41, bugcheck: c.code ? parseInt(c.code, 16) : 0, msg: `BugcheckCode=${c.code ? parseInt(c.code, 16) : 0} PowerButton=0` }))) },
    applog: { total: 96, groups: [
      { provider: 'Application Error', id: 1000, count: 21, last: ago(0, 20), msg: 'Faulting application name: game.exe, version: 1.4.2.0' },
      { provider: 'Application Hang', id: 1002, count: 2, last: ago(2, 6), msg: 'The program explorer.exe stopped interacting with Windows.' },
      { provider: 'Microsoft-Windows-RestartManager', id: 10010, count: 9, last: ago(5), msg: 'Application could not be restarted.' }],
      appCrashes: [
        { app: 'game.exe', module: 'nvwgf2umx.dll', count: 12, last: ago(1, 2), kind: 'crash' },
        { app: 'RGBService.exe', module: 'ntdll.dll', count: 7, last: ago(0, 20), kind: 'crash' },
        { app: 'explorer.exe', module: null, count: 2, last: ago(2, 6), kind: 'hang' }] },
    dumps: dumps(),
    services: { missing: [{ name: 'ExampleUpdaterSvc', display: 'Example Updater Service', mode: 'Auto', path: 'C:\\Program Files\\Example\\updater.exe' }],
      stopped: [{ name: 'ExampleUpdaterSvc', display: 'Example Updater Service', state: 'Stopped', exit: 2 }, { name: 'sppsvc', display: 'Software Protection', state: 'Stopped', exit: 0 }] },
    kdrivers: [
      { name: 'nvlddmkm', desc: 'NVIDIA Windows Kernel Mode Driver', company: 'NVIDIA Corporation', date: ago(48), start: 'Manual', state: 'Running' },
      { name: 'rt640x64', desc: 'Realtek RT640 NT Driver', company: 'Realtek', date: ago(380), start: 'Manual', state: 'Running' }],
    startup: [
      { name: 'Discord', command: `"${USER}\\AppData\\Local\\Discord\\Update.exe" --processStart Discord.exe`, location: 'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run', enabled: true },
      { name: 'Steam', command: '"C:\\Program Files (x86)\\Steam\\steam.exe" -silent', location: 'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run', enabled: true },
      { name: 'OneDrive', command: `"${USER}\\AppData\\Local\\Microsoft\\OneDrive\\OneDrive.exe" /background`, location: 'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run', enabled: false },
      { name: 'SecurityHealth', command: '%windir%\\system32\\SecurityHealthSystray.exe', location: 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run', enabled: true }],
    tasks: [
      { task: '\\GoogleUpdateTaskMachineCore', exe: '"C:\\Program Files (x86)\\Google\\Update\\GoogleUpdate.exe" /c', exists: true },
      { task: '\\ExampleToolbarUpdate', exe: 'C:\\Program Files\\ExampleToolbar\\update.exe', exists: false }],
    junk: [
      { path: `${USER}\\AppData\\Local\\Temp`, size: 6.4 * GB },
      { path: 'C:\\Windows\\Temp', size: 380 * MB },
      { path: 'C:\\Windows\\SoftwareDistribution\\Download', size: 1.2 * GB },
      { path: 'C:\\$Recycle.Bin', size: 2.7 * GB }],
    updates: { hotfixes: [{ id: 'KB5060842', desc: 'Security Update', date: ago(9) }, { id: 'KB5058499', desc: 'Update', date: ago(37) }],
      failures: [{ time: ago(4), msg: 'Installation Failure: Windows failed to install the following update with error 0x80070643: Windows Defender Antivirus platform update.' }] },
    power: { scheme: 'Power Scheme GUID: 381b4222-f694-41f0-9685-ff5bb260df2e  (Balanced)', hiberfil: true, fastStartup: 1, sleepStates: 'The following sleep states are available on this system:\n    Standby (S3)\n    Hibernate\n    Fast Startup' },
    path: [
      { scope: 'Machine', dir: 'C:\\Windows\\system32', exists: true },
      { scope: 'Machine', dir: 'C:\\Program Files\\Git\\cmd', exists: true },
      { scope: 'User', dir: `${USER}\\AppData\\Local\\OldTool\\bin`, exists: false }],
    network: [
      { name: 'Ethernet', desc: 'Realtek Gaming 2.5GbE Family Controller', status: 'Up', speed: '2.5 Gbps', driver: '1125.21.903.2024' },
      { name: 'Wi-Fi', desc: 'Realtek RTL8852CE WiFi 6E PCI-E NIC', status: 'Disconnected', speed: '0 bps', driver: '6001.16.150.0' }],
  };
}

// ---------- volumes.ps1 / space.ps1 / games.ps1 ----------
function volumes() {
  return { isAdmin: true, profile: USER, appdata: `${USER}\\AppData`, volumes: overview().volumes.map(({ letter, label, size, free }) => ({ letter, label, size, free })) };
}
function node(p, n, s, f, c = []) { return { n, p, s, f, c }; }
function space(args) {
  const root = args[args.indexOf('-Path') + 1] || `${USER}\\AppData`;
  const j = (...a) => [root.replace(/\\$/, ''), ...a].join('\\');
  const tree = [
    node(j('Local'), 'Local', 61.8 * GB, 210000, [
      node(j('Local', 'NVIDIA'), 'NVIDIA', 14.2 * GB, 3100, [node(j('Local', 'NVIDIA', 'DXCache'), 'DXCache', 13.9 * GB, 2900)]),
      node(j('Local', 'Temp'), 'Temp', 6.4 * GB, 48000),
      node(j('Local', 'Google'), 'Google', 5.1 * GB, 41000, [node(j('Local', 'Google', 'Chrome'), 'Chrome', 5.1 * GB, 40900)]),
      node(j('Local', 'Docker'), 'Docker', 18.6 * GB, 120, [node(j('Local', 'Docker', 'wsl'), 'wsl', 18.6 * GB, 4)]),
      node(j('Local', 'Programs'), 'Programs', 7.3 * GB, 52000),
      node(j('Local', 'Discord'), 'Discord', 1.1 * GB, 1900),
      node(j('Local', 'D3DSCache'), 'D3DSCache', 2.4 * GB, 140)]),
    node(j('Roaming'), 'Roaming', 9.6 * GB, 64000, [
      node(j('Roaming', 'Code'), 'Code', 2.2 * GB, 21000),
      node(j('Roaming', 'Telegram Desktop'), 'Telegram Desktop', 4.8 * GB, 9000),
      node(j('Roaming', 'Spotify'), 'Spotify', 1.6 * GB, 3000)]),
    node(j('LocalLow'), 'LocalLow', 1.9 * GB, 8000)];
  const s = tree.reduce((a, x) => a + x.s, 0);
  const drive = /^[A-Z]:\\?$/i.test(root) ? overview().volumes.find((v) => v.letter === root[0].toUpperCase()) : null;
  return { isAdmin: true, root: { n: root, p: root, s, f: 282000, c: tree }, drive: drive ? { size: drive.size, free: drive.free } : null };
}
function games() {
  const g = (launcher, name, path, gb, days, exact = true) => ({ launcher, name, path, size: gb * GB, lastPlayed: days == null ? null : ago(days), exact });
  return { games: [
    g('Steam', 'Cyberpunk 2077', 'D:\\SteamLibrary\\steamapps\\common\\Cyberpunk 2077', 92, 3),
    g('Steam', "Baldur's Gate 3", 'D:\\SteamLibrary\\steamapps\\common\\Baldurs Gate 3', 148, 41),
    g('Steam', 'Counter-Strike 2', 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Counter-Strike Global Offensive', 37, 1),
    g('Steam', 'Red Dead Redemption 2', 'D:\\SteamLibrary\\steamapps\\common\\Red Dead Redemption 2', 121, 210),
    g('Epic', 'Fortnite', 'D:\\Epic Games\\Fortnite', 46, 15),
    g('HoYoPlay', 'Genshin Impact Game', 'C:\\Program Files\\HoYoPlay\\games\\Genshin Impact game', 88, 8, false)] };
}

// ---------- programs.ps1 ----------
function programs() {
  const a = (name, publisher, version, sizeMB, extra = {}) => ({ name, publisher, version, sizeKB: sizeMB * 1024, date: ago(30 + name.length * 7).slice(0, 10), scope: 'machine', location: `C:\\Program Files\\${name}`,
    uninstall: `"C:\\Program Files\\${name}\\uninstall.exe"`, quiet: null, key: `HKEY_LOCAL_MACHINE\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${name.replace(/\W/g, '')}`, orphan: false, exeMissing: false, locMissing: false, ...extra });
  return { isAdmin: true, apps: [
    a('7-Zip 24.09 (x64)', 'Igor Pavlov', '24.09', 6),
    a('Discord', 'Discord Inc.', '1.0.9188', 410, { scope: 'user' }),
    a('Google Chrome', 'Google LLC', '137.0.7151.69', 620),
    a('Microsoft Visual Studio Code', 'Microsoft Corporation', '1.101.0', 390, { scope: 'user' }),
    a('Git', 'The Git Development Community', '2.49.0', 340),
    a('NVIDIA App', 'NVIDIA Corporation', '11.0.4.159', 1240),
    a('Steam', 'Valve Corporation', '2.10.91.91', 980),
    a('Spotify', 'Spotify AB', '1.2.66.447', 320, { scope: 'user' }),
    a('Telegram Desktop', 'Telegram FZ-LLC', '5.15.4', 160, { scope: 'user' }),
    a('VLC media player', 'VideoLAN', '3.0.21', 170),
    a('Microsoft Edge', 'Microsoft Corporation', '137.0.3296.68', 760),
    a('Docker Desktop', 'Docker Inc.', '4.42.0', 2900),
    a('OBS Studio', 'OBS Project', '31.0.3', 450),
    a('Old Game Launcher', 'Example Games', '2.3.1', null, { orphan: true, exeMissing: true, locMissing: true }),
    a('Example Toolbar', 'Example Software', '1.0.4', null, { orphan: true, exeMissing: true, locMissing: false })] };
}

// ---------- clean-scan.ps1 / clean.ps1 ----------
function cleanScan() {
  const dr = (oem, orig, provider, cls, ver, days, old) => ({ oem, orig, provider, cls, ver, date: ago(days), old });
  return {
    isAdmin: true,
    restore: { count: 2, last: ago(9), lastDesc: 'Windows Update' },
    ghosts: [
      { name: 'USB Input Device', cls: 'HIDClass', id: 'USB\\VID_046D&PID_C52B&MI_02\\7&2A1B&0&0002' },
      { name: 'Generic PnP Monitor', cls: 'Monitor', id: 'DISPLAY\\DEL41A8\\5&1C2D3E4F&0&UID4352' },
      { name: 'USB Mass Storage Device', cls: 'USB', id: 'USB\\VID_0781&PID_5581\\4C530001' },
      { name: 'Headphones (Wireless Headset)', cls: 'AudioEndpoint', id: 'SWD\\MMDEVAPI\\{0.0.0.00000000}.{8F1A}' }],
    drivers: [
      dr('oem7.inf', 'nv_dispig.inf', 'NVIDIA', 'Display', '32.0.15.6094', 160, true),
      dr('oem3.inf', 'nv_dispig.inf', 'NVIDIA', 'Display', '31.0.15.5222', 330, true),
      dr('oem19.inf', 'rtkfilter.inf', 'Realtek Semiconductor Corp.', 'MEDIA', '6.0.9549.1', 600, false)],
    driversTotal: 61,
    tasks: [{ task: '\\ExampleToolbarUpdate', exe: 'C:\\Program Files\\ExampleToolbar\\update.exe' }],
    security: [
      { id: 'AntiVirusProduct|{D68DDC3A}', name: 'Windows Defender', cls: 'AntiVirusProduct', exe: 'windowsdefender://', exists: true },
      { id: 'AntiVirusProduct|{4E1A2B3C}', name: 'Example Antivirus', cls: 'AntiVirusProduct', exe: 'C:\\Program Files\\Example AV\\avui.exe', exists: false }],
    path: [{ id: `User|${USER}\\AppData\\Local\\OldTool\\bin`, scope: 'User', dir: `${USER}\\AppData\\Local\\OldTool\\bin` }],
    space: { free: 96 * GB, temp: 6.4 * GB, hiberfil: 12.8 * GB, fastStartup: 1, doCache: 640 * MB, wuDownload: 1.2 * GB, dumps: 416 * MB, recycle: 2.7 * GB },
  };
}
async function clean(args, emit) {
  let steps = [];
  try { steps = JSON.parse(fs.readFileSync(args[args.indexOf('-Plan') + 1], 'utf8')).steps || []; } catch {}
  for (const id of steps) {
    emit({ t: 'step', id, state: 'running' });
    emit({ t: 'log', line: `[demo] ${id}`, level: 'info' });
    await sleep(500);
    emit({ t: 'step', id, state: 'done', info: null });
  }
  return { ok: true, freed: 11.3 * GB, summary: {} };
}

// ---------- запуск ----------
const PROGRESS = {
  'diag.ps1': ['devices', 'drivers', 'syslog', 'crashes', 'applog', 'dumps', 'services', 'kdrivers', 'startup', 'tasks', 'junk', 'updates', 'power', 'path', 'network'],
  'clean-scan.ps1': ['restore', 'ghosts', 'drivers', 'tasks', 'security', 'path', 'space'],
  'space.ps1': ['Local', 'Roaming', 'LocalLow'],
};
const DATA = {
  'overview.ps1': overview, 'diag.ps1': diag, 'incidents.ps1': incidents, 'timeline.ps1': timeline,
  'volumes.ps1': volumes, 'space.ps1': space, 'games.ps1': games, 'programs.ps1': programs, 'clean-scan.ps1': cleanScan,
  'windbg.ps1': (args) => (args.includes('-Dump')
    ? { needInstall: false, cause: 'nvlddmkm.sys', bugcheck: '116', bugcheckStr: 'VIDEO_TDR_FAILURE', module: 'nvlddmkm', image: 'nvlddmkm.sys', process: 'System', bucket: '0x116_IMAGE_nvlddmkm.sys', symbol: 'nvlddmkm+e1e30', text: '[demo] !analyze -v' }
    : { needInstall: false, cdb: 'C:\\Program Files\\WindowsApps\\Microsoft.WinDbg\\amd64\\cdb.exe' }),
  'program-action.ps1': () => ({ ok: true, backup: null, stillInstalled: false }),
};

// ---------- live.ps1: показания каждые 2 с, пока не отменят ----------
const liveJobs = new Set();
function cancel(jobId) { liveJobs.delete(jobId); }
async function live(emit, jobId) {
  liveJobs.add(jobId);
  const walk = (v, lo, hi, step) => Math.max(lo, Math.min(hi, v + (Math.random() - 0.5) * step));
  let cpu = 14, gpu = 38, gt = 52, ram = 12.6, ct = 48;
  const disks = overview().disks;
  while (liveJobs.has(jobId)) {
    cpu = walk(cpu, 3, 60, 14); gpu = walk(gpu, 5, 99, 20); gt = walk(gt, 40, 72, 3); ram = walk(ram, 11, 15, 0.4); ct = walk(ct, 38, 70, 4);
    emit({ t: 'sample', data: {
      time: new Date().toISOString(),
      cpu: { load: Math.round(cpu), temp: Math.round(ct) },
      ram: { total: 32 * GB, free: (32 - ram) * GB },
      gpu: { name: 'NVIDIA GeForce RTX 4070', load: Math.round(gpu), temp: gt, vramUsed: 3100 + gpu * 40, vramTotal: 12282, power: 40 + gpu * 1.6, fan: 30 },
      disks: disks.map((d, i) => ({ id: d.id, busy: Math.round(Math.random() * (i ? 4 : 12)), read: Math.random() * 4e6, write: Math.random() * 2e6, temp: d.temp })),
      sensors: true,
    } });
    await sleep(2000);
  }
  return { ok: false, code: 1, data: null, stderr: '', cancelled: true };
}

async function run(script, args, emit, jobId = String(Math.random())) {
  if (script === 'live.ps1') return live(emit, jobId);
  const steps = PROGRESS[script] || [];
  for (let i = 0; i < steps.length; i++) { emit({ t: 'progress', step: steps[i], i: i + 1, n: steps.length }); await sleep(60); }
  await sleep(250);
  if (script === 'clean.ps1') return { ok: true, code: 0, data: await clean(args, emit), stderr: '', cancelled: false };
  const fn = DATA[script];
  if (!fn) return { ok: false, code: 1, data: null, stderr: `demo: no data for ${script}`, cancelled: false };
  return { ok: true, code: 0, data: fn(args), stderr: '', cancelled: false };
}

module.exports = { run, cancel };
