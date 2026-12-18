import { parseISO, type ISODate } from './dates';

export const CURRENCIES = [
  'USD', 'EUR', 'GBP', 'MXN', 'ARS', 'CLP', 'COP', 'PEN', 'UYU', 'BRL',
  'CAD', 'AUD', 'CHF', 'JPY', 'INR', 'CNY', 'KRW', 'SEK', 'NOK', 'PLN',
];

export function formatMoney(value: number, currency: string, locale: string, compact = false): string {
  const fractionDigits = Math.abs(value) >= 1000 || currency === 'JPY' || currency === 'KRW' || currency === 'CLP' ? 0 : 2;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: compact ? 0 : fractionDigits,
      maximumFractionDigits: compact ? 0 : fractionDigits,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export function formatDate(d: ISODate, locale: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  try {
    return new Intl.DateTimeFormat(locale, opts).format(parseISO(d));
  } catch {
    return d;
  }
}

export function monthName(key: string, locale: string, opts: Intl.DateTimeFormatOptions = { month: 'long', year: 'numeric' }) {
  return formatDate(`${key}-01`, locale, opts);
}
