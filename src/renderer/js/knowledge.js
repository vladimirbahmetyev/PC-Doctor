// Human explanations for bugcheck codes and common log events
export const BUGCHECKS = {
  '0x0': { name: 'Нет кода', text: 'Компьютер выключился без «синего экрана»: пропало питание, сработала защита блока питания, нажали Reset или система полностью зависла. Частые причины: нестабильный разгон/EXPO-XMP, перегрев, блок питания, драйвер видеокарты.' },
  '0xA': { name: 'IRQL_NOT_LESS_OR_EQUAL', text: 'Драйвер обратился к памяти, к которой нельзя. Обычно — кривой драйвер или нестабильная оперативная память.' },
  '0x19': { name: 'BAD_POOL_HEADER', text: 'Повреждение памяти ядра. Чаще всего — драйвер, реже — ОЗУ.' },
  '0x1A': { name: 'MEMORY_MANAGEMENT', text: 'Ошибка управления памятью. Проверьте ОЗУ (memtest/OCCT) и отключите разгон памяти.' },
  '0x1E': { name: 'KMODE_EXCEPTION_NOT_HANDLED', text: 'Исключение в драйвере режима ядра.' },
  '0x24': { name: 'NTFS_FILE_SYSTEM', text: 'Ошибка файловой системы. Запустите chkdsk и проверьте состояние диска.' },
  '0x3B': { name: 'SYSTEM_SERVICE_EXCEPTION', text: 'Сбой при системном вызове — часто драйвер видеокарты или антивирус.' },
  '0x50': { name: 'PAGE_FAULT_IN_NONPAGED_AREA', text: 'Обращение к несуществующей памяти: драйвер, ОЗУ или повреждённые системные файлы.' },
  '0x7A': { name: 'KERNEL_DATA_INPAGE_ERROR', text: 'Не удалось прочитать данные с диска в память. Проверьте диск и кабели.' },
  '0x7E': { name: 'SYSTEM_THREAD_EXCEPTION_NOT_HANDLED', text: 'Системный поток упал с исключением — чаще всего виноват конкретный драйвер.' },
  '0x7F': { name: 'UNEXPECTED_KERNEL_MODE_TRAP', text: 'Аппаратное исключение: нестабильный разгон CPU/ОЗУ или неисправность железа.' },
  '0x9F': { name: 'DRIVER_POWER_STATE_FAILURE', text: 'Драйвер не справился со сном/пробуждением. Обновите драйверы чипсета, сети, видео.' },
  '0xBE': { name: 'ATTEMPTED_WRITE_TO_READONLY_MEMORY', text: 'Драйвер пытался писать в защищённую память.' },
  '0xC2': { name: 'BAD_POOL_CALLER', text: 'Некорректная работа драйвера с памятью ядра.' },
  '0xD1': { name: 'DRIVER_IRQL_NOT_LESS_OR_EQUAL', text: 'Драйвер обратился к памяти на высоком IRQL — почти всегда виноват драйвер (сеть, звук, видео).' },
  '0xEF': { name: 'CRITICAL_PROCESS_DIED', text: 'Завершился критический процесс Windows. Проверьте системные файлы (sfc/DISM) и диск.' },
  '0x101': { name: 'CLOCK_WATCHDOG_TIMEOUT', text: 'Одно из ядер процессора перестало отвечать. Типично для нестабильного разгона/андервольта CPU (Curve Optimizer, PBO).' },
  '0x116': { name: 'VIDEO_TDR_FAILURE', text: 'Видеодрайвер не смог восстановиться после зависания видеокарты. Драйвер, разгон GPU или питание видеокарты.' },
  '0x117': { name: 'VIDEO_TDR_TIMEOUT_DETECTED', text: 'Видеокарта зависла, драйвер был перезапущен (экран мигнул). Это «живой» дамп без перезагрузки. Если повторяется — драйвер GPU, разгон или питание.' },
  '0x119': { name: 'VIDEO_SCHEDULER_INTERNAL_ERROR', text: 'Внутренняя ошибка планировщика видео — драйвер GPU.' },
  '0x124': { name: 'WHEA_UNCORRECTABLE_ERROR', text: 'Аппаратная ошибка, которую процессор не смог исправить: разгон, напряжения, перегрев, ОЗУ или сам CPU.' },
  '0x133': { name: 'DPC_WATCHDOG_VIOLATION', text: 'Драйвер слишком долго не отдавал процессор. Частые виновники — драйверы SSD/хранилища, сети, видео.' },
  '0x139': { name: 'KERNEL_SECURITY_CHECK_FAILURE', text: 'Нарушение целостности структур ядра — драйвер или ОЗУ.' },
  '0x141': { name: 'VIDEO_ENGINE_TIMEOUT_DETECTED', text: 'Движок видеокарты перестал отвечать, драйвер перезапущен. «Живой» дамп, без перезагрузки.' },
  '0x144': { name: 'BUGCODE_USB3_DRIVER', text: 'Ошибка USB-контроллера. Часто — проблемное USB-устройство или хаб.' },
  '0x154': { name: 'UNEXPECTED_STORE_EXCEPTION', text: 'Ошибка хранилища памяти — диск, драйвер хранилища или антивирус.' },
  '0x15F': { name: 'CONNECTED_STANDBY_WATCHDOG_TIMEOUT_LIVEDUMP', text: 'Проблема при переходе в современный режим сна.' },
  '0x193': { name: 'VIDEO_DXGKRNL_LIVEDUMP', text: 'Диагностический дамп графической подсистемы (без падения).' },
  '0x1A1': { name: 'WIN32K_CALLOUT_WATCHDOG_LIVEDUMP', text: 'Графическая подсистема долго не отвечала (подвисание интерфейса).' },
  '0x1B8': { name: 'MINICALL_ATTEMPT_ESCALATION', text: 'Внутренний сбой планировщика ядра.' },
  '0xC000021A': { name: 'WINLOGON_FATAL_ERROR', text: 'Критическая ошибка подсистемы входа — повреждены системные файлы.' },
};

export function bugcheck(code) {
  if (code == null) return null;
  const c = '0x' + String(code).replace(/^0x0*/i, '').toUpperCase();
  const key = c === '0x' ? '0x0' : c;
  return { code: key, ...(BUGCHECKS[key] || { name: 'Неизвестный код', text: 'Описание кода не найдено — разберите дамп через WinDbg.' }) };
}

export const LIVE_FOLDERS = {
  WATCHDOG: 'Видеокарта/драйвер видео зависли и были перезапущены',
  'NDIS': 'Сетевой драйвер завис',
  'USBHUB3': 'USB-контроллер завис',
  'PoW32kWatchdog': 'Подвисание графической подсистемы',
};

export const EVENT_HINTS = [
  [/DistributedCOM.*\b(10010|10016)$/i, 'Обычный «шум» Windows, на работу не влияет.'],
  [/Kernel-Power.*\b41$/i, 'Компьютер выключился некорректно (зависание, сброс или пропадание питания).'],
  [/EventLog.*\b6008$/i, 'Предыдущее выключение было неожиданным.'],
  [/WHEA/i, 'Аппаратная ошибка (CPU, ОЗУ, PCIe). Проверьте разгон и стабильность.'],
  [/^(disk|stornvme|storahci)\b.*\b(7|11|51|129|153)$/i, 'Ошибки диска или контроллера — проверьте кабели, драйвер и SMART.'],
  [/^Ntfs\b/i, 'Проблемы файловой системы — стоит запустить chkdsk.'],
  [/(Display.*\b4101$|nvlddmkm|amdkmdag)/i, 'Драйвер видеокарты перестал отвечать и был восстановлен.'],
  [/Service Control Manager.*\b(7000|7009|7011)$/i, 'Служба не запустилась вовремя.'],
  [/Service Control Manager.*\b(7031|7034)$/i, 'Служба неожиданно завершилась.'],
  [/WindowsUpdateClient.*\b20$/i, 'Не удалось установить обновление.'],
  [/Kernel-Processor-Power.*\b37$/i, 'Прошивка ограничивает частоту процессора (перегрев/питание).'],
];
export function hint(provider, id) {
  const s = `${provider} ${id}`;
  for (const [re, t] of EVENT_HINTS) if (re.test(s)) return t;
  return null;
}

export const DEVICE_CLASSES = {
  AudioEndpoint: 'Аудиовыходы', Bluetooth: 'Bluetooth', USB: 'USB', HIDClass: 'Устройства ввода', MEDIA: 'Звук', Display: 'Видеоадаптеры', Monitor: 'Мониторы',
  Net: 'Сетевые адаптеры', System: 'Системные', SCSIAdapter: 'Контроллеры хранения', DiskDrive: 'Диски', Volume: 'Тома', VolumeSnapshot: 'Теневые копии',
  SoftwareDevice: 'Программные устройства', SoftwareComponent: 'Программные компоненты', Processor: 'Процессоры', Firmware: 'Прошивки', Keyboard: 'Клавиатуры',
  Mouse: 'Мыши', Ports: 'Порты', Printer: 'Принтеры', PrintQueue: 'Очереди печати', Camera: 'Камеры', Image: 'Камеры', WPD: 'Портативные устройства', Biometric: 'Биометрия',
  SecurityDevices: 'Безопасность', Computer: 'Компьютер', HDC: 'IDE/SATA', Extension: 'Расширения', Sensor: 'Датчики', SmartCardReader: 'Смарт-карты', null: 'Без класса', '': 'Без класса',
};
