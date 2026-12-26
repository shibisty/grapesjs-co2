import { describe, expect, it } from 'vitest';
import { co2 as CO2 } from '@tgwf/co2';
import {
  DEFAULT_CONFIG,
  badgeInner,
  calculate,
  entryBytes,
  fill,
  formatBytes,
  formatCo2,
  isPublicHost,
  measurePage,
  normalizeConfig,
  readConfig,
  sumEntries,
} from '../src/core';

describe('calculate (CO2.js)', () => {
  it('SWD v4, page weight: perVisit with a rating', () => {
    const lib = new CO2({ model: 'swd', version: 4, rating: true }).perVisit(1_000_000, false) as { total: number; rating: string };
    const fp = calculate(1_000_000, { model: 'swd4', measure: 'weight' });
    expect(fp.co2).toBeCloseTo(lib.total, 10);
    expect(fp.rating).toBe(lib.rating);
    expect(fp.co2).toBeGreaterThan(0.1);
    expect(fp.co2).toBeLessThan(0.5);
  });

  it('green hosting lowers the figure', () => {
    const grey = calculate(2_000_000, { green: false });
    const green = calculate(2_000_000, { green: true });
    expect(green.co2).toBeLessThan(grey.co2);
    expect(green.green).toBe(true);
  });

  it('transfer uses perByte', () => {
    const lib = new CO2({ model: 'swd', version: 3, rating: true }).perByte(500_000, false) as { total: number; rating: string };
    const fp = calculate(500_000, { model: 'swd3', measure: 'transfer' });
    expect(fp.co2).toBeCloseTo(lib.total, 10);
    expect(fp.rating).toBe(lib.rating);
    // v3 perVisit adds returning-visitor assumptions: a different figure.
    expect(calculate(500_000, { model: 'swd3', measure: 'weight' }).co2).not.toBeCloseTo(fp.co2, 6);
  });

  it('OneByte: a number, no rating', () => {
    const lib = new CO2({ model: '1byte' }).perByte(1_000_000, false) as number;
    const fp = calculate(1_000_000, { model: '1byte', measure: 'weight' });
    expect(fp.co2).toBeCloseTo(lib, 10);
    expect(fp.rating).toBeNull();
  });

  it('nothing measured: zero, no crash', () => {
    expect(calculate(0).co2).toBe(0);
    expect(calculate(NaN).co2).toBe(0);
    expect(calculate(-5).rating).toBeNull();
    expect(calculate(10, { model: 'nope' as any }).model).toBe('swd4');
  });

  it('rating gets worse with weight', () => {
    expect(calculate(100_000).rating).toBe('A+');
    expect(calculate(20_000_000).rating).toBe('F');
  });
});

describe('measurement', () => {
  it('entry sizes', () => {
    expect(entryBytes({ transferSize: 1300, encodedBodySize: 1000, decodedBodySize: 4000 }, 'weight')).toBe(1300);
    expect(entryBytes({ transferSize: 0, encodedBodySize: 1000, decodedBodySize: 4000 }, 'weight')).toBe(1000);
    expect(entryBytes({ transferSize: 0, encodedBodySize: 1000, decodedBodySize: 4000 }, 'transfer')).toBe(0);
    expect(entryBytes({ transferSize: 0, encodedBodySize: 0, decodedBodySize: 0 }, 'weight')).toBe(-1);
  });

  it('sums; one URL counts once for weight; hidden sizes are reported', () => {
    const entries = [
      { name: 'https://x.test/', transferSize: 5000, encodedBodySize: 4700 },
      { name: 'https://x.test/a.png', transferSize: 0, encodedBodySize: 20000 },
      { name: 'https://x.test/a.png', transferSize: 20300, encodedBodySize: 20000 },
      { name: 'https://cdn.test/font.woff2', transferSize: 0, encodedBodySize: 0, decodedBodySize: 0 },
      { name: 'https://api.thegreenwebfoundation.org/greencheck/x.test', transferSize: 900 },
    ];
    expect(sumEntries(entries, 'weight')).toEqual({ bytes: 25300, requests: 3, unmeasured: 1 });
    expect(sumEntries(entries, 'transfer')).toEqual({ bytes: 25300, requests: 4, unmeasured: 1 });
  });

  it('reads the Performance API of a window', () => {
    const win = {
      performance: {
        getEntriesByType: (t: string) =>
          t === 'navigation' ? [{ name: 'https://x.test/', transferSize: 3000 }] : [{ name: 'https://x.test/s.css', transferSize: 2000 }],
      },
    } as unknown as Window;
    expect(measurePage(win, 'weight')).toEqual({ bytes: 5000, requests: 2, unmeasured: 0 });
    expect(measurePage({} as Window, 'weight').bytes).toBe(0);
  });

  it('public hosts only', () => {
    expect(isPublicHost('example.org')).toBe(true);
    expect(isPublicHost('www.thegreenwebfoundation.org')).toBe(true);
    ['localhost', '127.0.0.1', 'site.local', 'grapesjs.test', '', '[::1]', 'intranet'].forEach((h) => expect(isPublicHost(h)).toBe(false));
  });
});

describe('format and markup', () => {
  it('numbers', () => {
    expect(formatCo2(0.1234, 'en')).toBe('0.12');
    expect(formatCo2(1.2345, 'en')).toBe('1.23');
    expect(formatCo2(0.00412, 'en')).toBe('0.0041');
    expect(formatCo2(0, 'en')).toBe('0');
    expect(formatCo2(0.1234, 'ru')).toBe('0,12');
    expect(formatCo2(0.5, 'not a locale!')).toMatch(/0[.,]5/);
    expect(formatBytes(512, 'en')).toBe('512 B');
    expect(formatBytes(340_400, 'en')).toBe('340 kB');
    expect(formatBytes(1_234_000, 'en')).toBe('1.2 MB');
  });

  it('placeholders', () => {
    expect(fill('{co2} g, {size}, {nope}', { co2: '1', size: '2 kB' })).toBe('1 g, 2 kB, {nope}');
  });

  it('config from attributes; bad values fall back', () => {
    const el = document.createElement('div');
    el.setAttribute('data-co2-model', '1byte');
    el.setAttribute('data-co2-green', 'maybe');
    el.setAttribute('data-co2-text', '');
    const cfg = readConfig(el);
    expect(cfg.model).toBe('1byte');
    expect(cfg.green).toBe('auto');
    expect(cfg.text).toBe('');
    expect(cfg.details).toBe(DEFAULT_CONFIG.details);
    expect(normalizeConfig(null)).toEqual(DEFAULT_CONFIG);
  });

  it('badge markup escapes the texts and shows the rating', () => {
    const cfg = { ...DEFAULT_CONFIG, text: '<b>{co2}</b> g', details: '{size} / {requests}' };
    const fp = calculate(1_000_000, { green: true });
    const html = badgeInner(cfg, fp, { bytes: 1_000_000, requests: 12, unmeasured: 0 }, 'en');
    expect(html).toContain('&lt;b&gt;');
    expect(html).not.toContain('<b>');
    expect(html).toContain(`data-co2-grade="${fp.rating}"`);
    expect(html).toContain('gjs-co2__icon--green');
    expect(html).toContain('1 MB / 12');
    const empty = badgeInner({ ...DEFAULT_CONFIG, details: '' }, null, null, 'en');
    expect(empty).toContain('— g of CO₂e');
    expect(empty).not.toContain('gjs-co2__details');
    expect(empty).not.toContain('data-co2-grade');
  });
});
