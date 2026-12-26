import { afterEach, describe, expect, it, vi } from 'vitest';
import { RUNTIME_GLOBAL, RUNTIME_JS } from '../src/runtime.generated';
import { exportScript } from '../src/component';
import { calculate } from '../src/core';
import type { SiteApi } from '../src/site/runtime';

interface Entry {
  name: string;
  transferSize?: number;
  encodedBodySize?: number;
  decodedBodySize?: number;
}

/** A page-like window: jsdom's document, our own timings / location / storage. */
function fakeWindow(opts: { entries: Entry[]; hostname?: string; fetch?: any; frameClass?: string }) {
  const store: Record<string, string> = {};
  const observers: Array<() => void> = [];
  const win: any = {
    document,
    navigator: { language: 'en' },
    location: { hostname: opts.hostname || 'localhost' },
    frameElement: opts.frameClass ? { className: opts.frameClass } : null,
    localStorage: {
      getItem: (k: string) => (k in store ? store[k] : null),
      setItem: (k: string, v: string) => void (store[k] = v),
    },
    performance: {
      getEntriesByType: (t: string) => (t === 'navigation' ? opts.entries.slice(0, 1) : opts.entries.slice(1)),
    },
    PerformanceObserver: class {
      constructor(cb: () => void) {
        observers.push(cb);
      }
      observe() {}
    },
    CustomEvent: window.CustomEvent,
    addEventListener: () => {},
    setTimeout,
    clearTimeout,
  };
  return { win, store, observers };
}

function boot(win: any): SiteApi {
  // The same code the published page runs.
  const factory = new Function(`${RUNTIME_JS}\nreturn ${RUNTIME_GLOBAL};`)();
  return factory.create(win);
}

function badge(attrs: Record<string, string> = {}): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('data-gjs-co2', '');
  el.className = 'gjs-co2';
  Object.keys(attrs).forEach((k) => el.setAttribute(k, attrs[k]));
  document.body.appendChild(el);
  return el;
}

const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const ENTRIES: Entry[] = [
  { name: 'https://site.example.org/', transferSize: 12_000, encodedBodySize: 11_700 },
  { name: 'https://site.example.org/app.css', transferSize: 0, encodedBodySize: 38_000 },
  { name: 'https://site.example.org/hero.jpg', transferSize: 450_000, encodedBodySize: 449_700 },
];

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('site runtime (the generated bundle)', () => {
  it('is safe inside an inline <script>', () => {
    expect(RUNTIME_JS).not.toMatch(/<\/script/i);
    expect(RUNTIME_JS).not.toContain('<!--');
    expect(exportScript().startsWith('function(props){')).toBe(true);
  });

  it('measures the page and draws the badge', async () => {
    const { win } = fakeWindow({ entries: ENTRIES });
    const api = boot(win);
    const el = badge({ 'data-co2-text': '{co2} g / {size} / {requests} / {rating}', 'data-co2-green': 'no' });
    const events: any[] = [];
    el.addEventListener('gjs:co2', (e: any) => events.push(e.detail));
    api.mount(el, {});
    await wait();
    const expected = calculate(500_000, { model: 'swd4', measure: 'weight', green: false });
    expect(el.querySelector('.gjs-co2__text')!.textContent).toBe(`${expected.co2.toPrecision(2).replace(/0+$/, '')} g / 500 kB / 3 / ${expected.rating}`);
    expect(el.querySelector('.gjs-co2__rating')!.getAttribute('data-co2-grade')).toBe(expected.rating);
    expect(api.get(el)!.bytes).toBe(500_000);
    expect(events).toHaveLength(1);
    expect(events[0].co2).toBeCloseTo(expected.co2, 10);
  });

  it('"transfer" counts only what was sent; "yes" is green without a request', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { win } = fakeWindow({ entries: ENTRIES, hostname: 'site.example.org' });
    const api = boot(win);
    const el = badge({ 'data-co2-measure': 'transfer', 'data-co2-green': 'yes' });
    api.mount(el);
    await wait();
    expect(api.get(el)!.bytes).toBe(462_000);
    expect(api.get(el)!.green).toBe(true);
    expect(el.querySelector('.gjs-co2__icon--green')).not.toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('"auto": asks the Green Web Foundation once and caches the answer', async () => {
    const fetchSpy = vi.fn(async (..._args: unknown[]) => ({ json: async () => ({ green: true }) }));
    vi.stubGlobal('fetch', fetchSpy);
    const { win, store } = fakeWindow({ entries: ENTRIES, hostname: 'site.example.org' });
    const api = boot(win);
    const a = badge({ 'data-co2-green': 'auto' });
    const b = badge({ 'data-co2-green': 'auto' });
    api.mount(a, { greenCacheDays: 7 });
    api.mount(b, { greenCacheDays: 7 });
    await wait(40);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0][0])).toContain('greencheck/site.example.org');
    expect(api.get(a)!.green).toBe(true);
    expect(api.get(b)!.green).toBe(true);
    expect(JSON.parse(store['gjs-co2:green:site.example.org']).v).toBe(true);

    // Next page view: the cached answer, no request.
    const next = fakeWindow({ entries: ENTRIES, hostname: 'site.example.org' });
    next.store['gjs-co2:green:site.example.org'] = store['gjs-co2:green:site.example.org'];
    const api2 = boot(next.win);
    const c = badge({ 'data-co2-green': 'auto' });
    api2.mount(c, { greenCacheDays: 7 });
    await wait();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(api2.get(c)!.green).toBe(true);
  });

  it('"auto" on a local host or with a failing API: not green, no crash', async () => {
    const fetchSpy = vi.fn(async () => {
      throw new Error('offline');
    });
    vi.stubGlobal('fetch', fetchSpy);
    const local = fakeWindow({ entries: ENTRIES, hostname: 'localhost' });
    const el = badge();
    const api = boot(local.win);
    api.mount(el);
    await wait();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(api.get(el)!.green).toBe(false);

    const pub = fakeWindow({ entries: ENTRIES, hostname: 'site.example.org' });
    const el2 = badge();
    const api2 = boot(pub.win);
    api2.mount(el2);
    await wait(40);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(api2.get(el2)!.green).toBe(false);
    expect(el2.textContent).toContain('CO₂e');
  });

  it('redraws when more resources arrive', async () => {
    const entries = ENTRIES.slice();
    const { win, observers } = fakeWindow({ entries });
    const api = boot(win);
    const el = badge({ 'data-co2-green': 'no' });
    api.mount(el);
    await wait();
    const before = api.get(el)!.co2;
    entries.push({ name: 'https://site.example.org/lazy.jpg', transferSize: 900_000 });
    expect(observers).toHaveLength(1);
    observers[0]();
    await wait(450);
    expect(api.get(el)!.bytes).toBe(1_400_000);
    expect(api.get(el)!.co2).toBeGreaterThan(before);
  });

  it('does nothing inside the editor canvas', async () => {
    const { win } = fakeWindow({ entries: ENTRIES, frameClass: 'gjs-frame' });
    const api = boot(win);
    const el = badge();
    el.textContent = 'editor estimate';
    api.mount(el);
    await wait();
    expect(el.textContent).toBe('editor estimate');
    expect(api.get(el)).toBeNull();
  });
});

describe('standalone runtime (SITE_SCRIPT)', () => {
  it('finds the badges on the page and those added later', async () => {
    const { SITE_SCRIPT } = await import('../src/component');
    expect(SITE_SCRIPT).not.toMatch(/<\/script/i);
    const { win } = fakeWindow({ entries: ENTRIES });
    (win as any).MutationObserver = window.MutationObserver;
    const first = badge({ 'data-co2-green': 'no' });
    new Function('window', SITE_SCRIPT)(win);
    const api = (win as any).gjsCo2 as SiteApi;
    await wait();
    expect(api.get(first)!.bytes).toBe(500_000);
    const later = badge({ 'data-co2-green': 'no' });
    await wait(30);
    expect(api.get(later)!.bytes).toBe(500_000);
    expect(later.querySelector('.gjs-co2__text')).not.toBeNull();
  });

  it('does nothing in the editor’s canvas', async () => {
    const { SITE_SCRIPT } = await import('../src/component');
    const { win } = fakeWindow({ entries: ENTRIES, frameClass: 'gjs-frame' });
    const el = badge();
    new Function('window', SITE_SCRIPT)(win);
    await wait();
    expect((win as any).gjsCo2.get(el)).toBeNull();
  });
});
