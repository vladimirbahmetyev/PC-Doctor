// Язык интерфейса: русский, если язык отображения Windows русский, иначе английский
// (PCDOC_LANG=ru|en переопределяет). Строки задаются парой прямо на месте: T('Обзор', 'Overview').
const info = window.api?.lang || { lang: 'en', locale: 'en-US' };

export const LANG = info.lang === 'ru' ? 'ru' : 'en';
export const RU = LANG === 'ru';
// даты и числа: в русском интерфейсе — по-русски; в английском — по региональным настройкам Windows,
// если они английские (en-US, en-GB…), иначе en-GB, чтобы не смешивать языки («21 дек.» в английском тексте)
export const LOCALE = RU ? 'ru-RU' : /^en/i.test(info.locale || '') ? info.locale : 'en-GB';

export const T = (ru, en) => (RU ? ru : en);

// Склонение по числу. ru: [1, 2–4, 5+] — «день, дня, дней»; en: [1, other] — «day, days»
// (одного набора может не быть: T() вычисляет обе ветки, поэтому берём тот, что есть)
export function plural(n, ru, en) {
  if ((!RU && en) || !ru) return Math.abs(n) === 1 ? en[0] : en[1] ?? en[0];
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return ru[2];
  if (b > 1 && b < 5) return ru[1];
  if (b === 1) return ru[0];
  return ru[2];
}
