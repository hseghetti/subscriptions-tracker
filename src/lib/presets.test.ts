import { describe, expect, it } from 'vitest';
import { CATEGORIES, CYCLES } from './billing';
import { cancelSearchUrl, PLAY_SUBSCRIPTIONS_URL, PRESETS } from './presets';

describe('PRESETS', () => {
  it('has unique, non-empty names', () => {
    const names = PRESETS.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    names.forEach((n) => expect(n.trim()).toBe(n));
  });
  it('uses only valid cycles and categories', () => {
    for (const p of PRESETS) {
      expect(CYCLES).toContain(p.cycle);
      expect(CATEGORIES).toContain(p.category);
    }
  });
  it('only ships https cancel links', () => {
    for (const p of PRESETS) if (p.cancelUrl) expect(p.cancelUrl).toMatch(/^https:\/\//);
    expect(PLAY_SUBSCRIPTIONS_URL).toMatch(/^https:\/\//);
  });
});

describe('cancelSearchUrl', () => {
  it('encodes the service name safely', () => {
    const url = cancelSearchUrl('A&B "Pro" #1');
    expect(url.startsWith('https://www.google.com/search?q=')).toBe(true);
    expect(url).not.toMatch(/[ "#]/);
    expect(decodeURIComponent(url.split('q=')[1])).toBe('how to cancel A&B "Pro" #1 subscription');
  });
});
