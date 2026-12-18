import { describe, expect, it } from 'vitest';
import { CURRENCIES, formatDate, formatMoney, monthName } from './money';

describe('formatMoney', () => {
  it('formats by locale and currency', () => {
    expect(formatMoney(1234.5, 'USD', 'en-US')).toBe('$1,235'); // >= 1000 drops cents
    expect(formatMoney(15.49, 'USD', 'en-US')).toBe('$15.49');
    expect(formatMoney(15.49, 'EUR', 'es-ES').replace(/\s/g, ' ')).toBe('15,49 €');
  });
  it('uses no decimals for zero-decimal currencies', () => {
    expect(formatMoney(1500, 'JPY', 'ja-JP')).toMatch(/1,500|1500/);
    expect(formatMoney(15, 'JPY', 'en-US')).not.toContain('.');
  });
  it('compact mode drops decimals', () => {
    expect(formatMoney(719.88, 'USD', 'en-US', true)).toBe('$720');
  });
  it('handles zero and negatives', () => {
    expect(formatMoney(0, 'USD', 'en-US')).toBe('$0.00');
    expect(formatMoney(-5, 'USD', 'en-US')).toContain('5.00');
  });
  it('falls back instead of throwing on an invalid currency', () => {
    expect(formatMoney(5, 'NOPE!', 'en-US')).toBe('NOPE! 5.00');
  });
  it('every supported currency is a valid ISO-style code that formats', () => {
    for (const c of CURRENCIES) {
      expect(c).toMatch(/^[A-Z]{3}$/);
      expect(formatMoney(9.99, c, 'en-US')).toMatch(/\d/);
    }
    expect(new Set(CURRENCIES).size).toBe(CURRENCIES.length);
  });
});

describe('formatDate / monthName', () => {
  it('formats short dates in each language', () => {
    expect(formatDate('2026-12-19', 'en-US')).toBe('Dec 19');
    expect(formatDate('2026-12-19', 'es-ES')).toMatch(/19 dic/);
  });
  it('month names carry the year', () => {
    expect(monthName('2026-12', 'en-US')).toBe('December 2026');
    expect(monthName('2027-01', 'es-ES').toLowerCase()).toContain('enero');
  });
  it('returns the raw value for garbage rather than crashing', () => {
    expect(() => formatDate('garbage', 'en-US')).not.toThrow();
  });
});
