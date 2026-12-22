// Human explanations for bugcheck codes and common log events (RU / EN)
import { T } from './i18n.js';

const B = (name, ru, en) => ({ name, text: T(ru, en) });
export const BUGCHECKS = {
  '0x0': { name: T('Нет кода', 'No code'), text: T('Компьютер выключился без «синего экрана»: пропало питание, сработала защита блока питания, нажали Reset или система полностью зависла. Частые причины: нестабильный разгон/EXPO-XMP, перегрев, блок питания, драйвер видеокарты.',
    'The PC turned off without a blue screen: power loss, PSU protection, the Reset button or a complete freeze. Common causes: unstable overclocking or EXPO/XMP, overheating, the power supply, the GPU driver.') },
  '0xA': B('IRQL_NOT_LESS_OR_EQUAL', 'Драйвер обратился к памяти, к которой нельзя. Обычно — кривой драйвер или нестабильная оперативная память.', 'A driver accessed memory it must not touch. Usually a faulty driver or unstable RAM.'),
  '0x19': B('BAD_POOL_HEADER', 'Повреждение памяти ядра. Чаще всего — драйвер, реже — ОЗУ.', 'Kernel memory corruption. Usually a driver, less often RAM.'),
  '0x1A': B('MEMORY_MANAGEMENT', 'Ошибка управления памятью. Проверьте ОЗУ (memtest/OCCT) и отключите разгон памяти.', 'A memory management error. Test RAM (memtest, OCCT) and turn off memory overclocking.'),
  '0x1E': B('KMODE_EXCEPTION_NOT_HANDLED', 'Исключение в драйвере режима ядра.', 'An exception in a kernel-mode driver.'),
  '0x24': B('NTFS_FILE_SYSTEM', 'Ошибка файловой системы. Запустите chkdsk и проверьте состояние диска.', 'A file system error. Run chkdsk and check the disk health.'),
  '0x3B': B('SYSTEM_SERVICE_EXCEPTION', 'Сбой при системном вызове — часто драйвер видеокарты или антивирус.', 'A failure in a system call, often the GPU driver or an antivirus.'),
  '0x50': B('PAGE_FAULT_IN_NONPAGED_AREA', 'Обращение к несуществующей памяти: драйвер, ОЗУ или повреждённые системные файлы.', 'Access to invalid memory: a driver, RAM or damaged system files.'),
  '0x7A': B('KERNEL_DATA_INPAGE_ERROR', 'Не удалось прочитать данные с диска в память. Проверьте диск и кабели.', 'Data could not be read from disk into memory. Check the disk and cables.'),
  '0x7E': B('SYSTEM_THREAD_EXCEPTION_NOT_HANDLED', 'Системный поток упал с исключением — чаще всего виноват конкретный драйвер.', 'A system thread crashed with an exception, usually caused by a specific driver.'),
  '0x7F': B('UNEXPECTED_KERNEL_MODE_TRAP', 'Аппаратное исключение: нестабильный разгон CPU/ОЗУ или неисправность железа.', 'A hardware exception: unstable CPU or RAM overclocking, or faulty hardware.'),
  '0x9F': B('DRIVER_POWER_STATE_FAILURE', 'Драйвер не справился со сном/пробуждением. Обновите драйверы чипсета, сети, видео.', 'A driver failed on sleep or wake. Update chipset, network and GPU drivers.'),
  '0xBE': B('ATTEMPTED_WRITE_TO_READONLY_MEMORY', 'Драйвер пытался писать в защищённую память.', 'A driver tried to write to read-only memory.'),
  '0xC2': B('BAD_POOL_CALLER', 'Некорректная работа драйвера с памятью ядра.', 'A driver misused kernel memory.'),
  '0xD1': B('DRIVER_IRQL_NOT_LESS_OR_EQUAL', 'Драйвер обратился к памяти на высоком IRQL — почти всегда виноват драйвер (сеть, звук, видео).', 'A driver accessed memory at a high IRQL; almost always a driver (network, audio, GPU).'),
  '0xEF': B('CRITICAL_PROCESS_DIED', 'Завершился критический процесс Windows. Проверьте системные файлы (sfc/DISM) и диск.', 'A critical Windows process ended. Check system files (sfc, DISM) and the disk.'),
  '0x101': B('CLOCK_WATCHDOG_TIMEOUT', 'Одно из ядер процессора перестало отвечать. Типично для нестабильного разгона/андервольта CPU (Curve Optimizer, PBO).', 'A CPU core stopped responding. Typical of unstable CPU overclocking or undervolting (Curve Optimizer, PBO).'),
  '0x116': B('VIDEO_TDR_FAILURE', 'Видеодрайвер не смог восстановиться после зависания видеокарты. Драйвер, разгон GPU или питание видеокарты.', 'The GPU driver could not recover after the GPU hung. The driver, GPU overclocking or GPU power.'),
  '0x117': B('VIDEO_TDR_TIMEOUT_DETECTED', 'Видеокарта зависла, драйвер был перезапущен (экран мигнул). Это «живой» дамп без перезагрузки. Если повторяется — драйвер GPU, разгон или питание.', 'The GPU hung and the driver was restarted (the screen flickered). A live dump without a restart. If it repeats: the GPU driver, overclocking or power.'),
  '0x119': B('VIDEO_SCHEDULER_INTERNAL_ERROR', 'Внутренняя ошибка планировщика видео — драйвер GPU.', 'An internal error of the video scheduler: the GPU driver.'),
  '0x124': B('WHEA_UNCORRECTABLE_ERROR', 'Аппаратная ошибка, которую процессор не смог исправить: разгон, напряжения, перегрев, ОЗУ или сам CPU.', 'A hardware error the CPU could not correct: overclocking, voltages, overheating, RAM or the CPU itself.'),
  '0x133': B('DPC_WATCHDOG_VIOLATION', 'Драйвер слишком долго не отдавал процессор. Частые виновники — драйверы SSD/хранилища, сети, видео.', 'A driver held the CPU too long. Common culprits: SSD or storage, network and GPU drivers.'),
  '0x139': B('KERNEL_SECURITY_CHECK_FAILURE', 'Нарушение целостности структур ядра — драйвер или ОЗУ.', 'Kernel data structures were corrupted: a driver or RAM.'),
  '0x141': B('VIDEO_ENGINE_TIMEOUT_DETECTED', 'Движок видеокарты перестал отвечать, драйвер перезапущен. «Живой» дамп, без перезагрузки.', 'A GPU engine stopped responding and the driver was restarted. A live dump, no restart.'),
  '0x144': B('BUGCODE_USB3_DRIVER', 'Ошибка USB-контроллера. Часто — проблемное USB-устройство или хаб.', 'A USB controller error, often a problematic USB device or hub.'),
  '0x154': B('UNEXPECTED_STORE_EXCEPTION', 'Ошибка хранилища памяти — диск, драйвер хранилища или антивирус.', 'A memory store error: the disk, a storage driver or an antivirus.'),
  '0x15F': B('CONNECTED_STANDBY_WATCHDOG_TIMEOUT_LIVEDUMP', 'Проблема при переходе в современный режим сна.', 'A problem entering Modern Standby.'),
  '0x193': B('VIDEO_DXGKRNL_LIVEDUMP', 'Диагностический дамп графической подсистемы (без падения).', 'A diagnostic dump of the graphics subsystem (no crash).'),
  '0x1A1': B('WIN32K_CALLOUT_WATCHDOG_LIVEDUMP', 'Графическая подсистема долго не отвечала (подвисание интерфейса).', 'The graphics subsystem did not respond for a long time (UI freeze).'),
  '0x1B8': B('MINICALL_ATTEMPT_ESCALATION', 'Внутренний сбой планировщика ядра.', 'An internal failure of the kernel scheduler.'),
  '0xC000021A': B('WINLOGON_FATAL_ERROR', 'Критическая ошибка подсистемы входа — повреждены системные файлы.', 'A fatal error of the logon subsystem: damaged system files.'),
};

export function bugcheck(code) {
  if (code == null) return null;
  const c = '0x' + String(code).replace(/^0x0*/i, '').toUpperCase();
  const key = c === '0x' ? '0x0' : c;
  return { code: key, ...(BUGCHECKS[key] || { name: T('Неизвестный код', 'Unknown code'), text: T('Описание кода не найдено — разберите дамп через WinDbg.', 'No description for this code; analyze the dump with WinDbg.') }) };
}

export const LIVE_FOLDERS = {
  WATCHDOG: T('Видеокарта/драйвер видео зависли и были перезапущены', 'The GPU or its driver hung and was restarted'),
  NDIS: T('Сетевой драйвер завис', 'The network driver hung'),
  USBHUB3: T('USB-контроллер завис', 'The USB controller hung'),
  PoW32kWatchdog: T('Подвисание графической подсистемы', 'The graphics subsystem stalled'),
};

export const EVENT_HINTS = [
  [/DistributedCOM.*\b(10010|10016)$/i, T('Обычный «шум» Windows, на работу не влияет.', 'Routine Windows noise; harmless.')],
  [/Kernel-Power.*\b41$/i, T('Компьютер выключился некорректно (зависание, сброс или пропадание питания).', 'The PC shut down improperly (a freeze, reset or power loss).')],
  [/EventLog.*\b6008$/i, T('Предыдущее выключение было неожиданным.', 'The previous shutdown was unexpected.')],
  [/WHEA/i, T('Аппаратная ошибка (CPU, ОЗУ, PCIe). Проверьте разгон и стабильность.', 'A hardware error (CPU, RAM, PCIe). Check overclocking and stability.')],
  [/^(disk|stornvme|storahci)\b.*\b(7|11|51|129|153)$/i, T('Ошибки диска или контроллера — проверьте кабели, драйвер и SMART.', 'Disk or controller errors: check cables, the driver and SMART.')],
  [/^Ntfs\b/i, T('Проблемы файловой системы — стоит запустить chkdsk.', 'File system problems; run chkdsk.')],
  [/(Display.*\b4101$|nvlddmkm|amdkmdag)/i, T('Драйвер видеокарты перестал отвечать и был восстановлен.', 'The GPU driver stopped responding and was recovered.')],
  [/Service Control Manager.*\b(7000|7009|7011)$/i, T('Служба не запустилась вовремя.', 'A service did not start in time.')],
  [/Service Control Manager.*\b(7031|7034)$/i, T('Служба неожиданно завершилась.', 'A service ended unexpectedly.')],
  [/WindowsUpdateClient.*\b20$/i, T('Не удалось установить обновление.', 'An update failed to install.')],
  [/Kernel-Processor-Power.*\b37$/i, T('Прошивка ограничивает частоту процессора (перегрев/питание).', 'Firmware is limiting the CPU speed (overheating or power).')],
];
export function hint(provider, id) {
  const s = `${provider} ${id}`;
  for (const [re, t] of EVENT_HINTS) if (re.test(s)) return t;
  return null;
}

const NO_CLASS = T('Без класса', 'No class');
export const DEVICE_CLASSES = {
  AudioEndpoint: T('Аудиовыходы', 'Audio endpoints'), Bluetooth: 'Bluetooth', USB: 'USB', HIDClass: T('Устройства ввода', 'Input devices'), MEDIA: T('Звук', 'Sound'),
  Display: T('Видеоадаптеры', 'Display adapters'), Monitor: T('Мониторы', 'Monitors'), Net: T('Сетевые адаптеры', 'Network adapters'), System: T('Системные', 'System'),
  SCSIAdapter: T('Контроллеры хранения', 'Storage controllers'), DiskDrive: T('Диски', 'Disk drives'), Volume: T('Тома', 'Volumes'), VolumeSnapshot: T('Теневые копии', 'Shadow copies'),
  SoftwareDevice: T('Программные устройства', 'Software devices'), SoftwareComponent: T('Программные компоненты', 'Software components'), Processor: T('Процессоры', 'Processors'),
  Firmware: T('Прошивки', 'Firmware'), Keyboard: T('Клавиатуры', 'Keyboards'), Mouse: T('Мыши', 'Mice'), Ports: T('Порты', 'Ports'), Printer: T('Принтеры', 'Printers'),
  PrintQueue: T('Очереди печати', 'Print queues'), Camera: T('Камеры', 'Cameras'), Image: T('Камеры', 'Cameras'), WPD: T('Портативные устройства', 'Portable devices'),
  Biometric: T('Биометрия', 'Biometric'), SecurityDevices: T('Безопасность', 'Security devices'), Computer: T('Компьютер', 'Computer'), HDC: 'IDE/SATA',
  Extension: T('Расширения', 'Extensions'), Sensor: T('Датчики', 'Sensors'), SmartCardReader: T('Смарт-карты', 'Smart card readers'), null: NO_CLASS, '': NO_CLASS,
};
