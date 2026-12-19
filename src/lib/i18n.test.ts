import { beforeEach, describe, expect, it, vi } from 'vitest';

const getLocales = vi.fn();
vi.mock('expo-localization', () => ({ getLocales: () => getLocales() }));

import { detectLocale, dictionaries, makeT } from './i18n';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('dictionaries', () => {
  const en = dictionaries.en;
  const es = dictionaries.es;

  it('Spanish has exactly the English keys', () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
  });
  it('no empty strings', () => {
    for (const d of [en, es]) for (const [k, v] of Object.entries(d)) expect(v.trim(), k).not.toBe('');
  });
  it('translations keep the same {placeholders} as the source', () => {
    for (const k of Object.keys(en)) expect(placeholders(es[k as keyof typeof es]), k).toEqual(placeholders(en[k as keyof typeof en]));
  });
  it('every cycle and category has a label', () => {
    for (const k of ['weekly', 'monthly', 'quarterly', 'semiannual', 'annual']) expect(en).toHaveProperty(`cycle_${k}`);
    for (const k of ['streaming', 'music', 'software', 'cloud', 'gaming', 'fitness', 'news', 'education', 'shopping', 'other']) expect(en).toHaveProperty(`cat_${k}`);
  });
  it('Spanish is actually translated (not a copy of English) for user-facing copy', () => {
    const same = Object.keys(en).filter((k) => en[k as keyof typeof en] === es[k as keyof typeof es]);
    // brand names and cognates (Total, General, Streaming, Fitness) are identical in Spanish
    expect(same.sort()).toEqual(['appName', 'cat_streaming', 'cat_fitness', 'monthTotal', 'sectionGeneral', 'priceUpRow'].sort());
  });
});

describe('makeT', () => {
  it('interpolates every occurrence of a param', () => {
    const t = makeT('en');
    expect(t('inDays', { count: 5 })).toBe('In 5 days');
    expect(t('perMonthApprox', { monthly: '$1', daily: '$2' })).toBe('≈ $1 a month · $2 a day');
  });
  it('switches language and falls back to English for unknown ones', () => {
    expect(makeT('es')('today')).toBe('Hoy');
    expect(makeT('fr')('today')).toBe('Today');
  });
  it('leaves unknown placeholders untouched', () => {
    expect(makeT('en')('inDays')).toBe('In {count} days');
  });
  it('does not treat params as regex or replacement patterns', () => {
    expect(makeT('en')('inDays', { count: '$& $1' })).toBe('In $& $1 days');
  });
});

describe('detectLocale', () => {
  beforeEach(() => getLocales.mockReset());
  it('detects Spanish with region and currency', () => {
    getLocales.mockReturnValue([{ languageCode: 'es', languageTag: 'es-MX', currencyCode: 'MXN' }]);
    expect(detectLocale()).toEqual({ language: 'es', tag: 'es-MX', currency: 'MXN' });
  });
  it('maps any other language to English but keeps the tag for number formats', () => {
    getLocales.mockReturnValue([{ languageCode: 'de', languageTag: 'de-DE', currencyCode: 'EUR' }]);
    expect(detectLocale()).toEqual({ language: 'en', tag: 'de-DE', currency: 'EUR' });
  });
  it('survives missing data and thrown errors', () => {
    getLocales.mockReturnValue([{ languageCode: null, languageTag: 'en-US', currencyCode: null }]);
    expect(detectLocale().currency).toBeNull();
    getLocales.mockImplementation(() => { throw new Error('native module missing'); });
    expect(detectLocale()).toEqual({ language: 'en', tag: 'en-US', currency: null });
    getLocales.mockReturnValue([]);
    expect(detectLocale().language).toBe('en');
  });
});
