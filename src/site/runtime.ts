/**
 * The published page's side of the badge. scripts/build-runtime.mjs bundles
 * this file with CO2.js into one script (src/runtime.generated.ts); the
 * badge's export script puts it on the page once and calls
 * `window.gjsCo2.mount(element, config)` for every badge.
 */
import { calculate, checkGreen, isPublicHost, measurePage, normalizeConfig, paint, readConfig, type BadgeConfig, type Footprint, type Measure, type Measurement } from '../core';

export interface SiteConfig {
  /** Days a green hosting answer is kept in localStorage. */
  greenCacheDays?: number;
  /** Texts and settings of a badge without its own `data-co2-*` attributes. */
  defaults?: Partial<BadgeConfig>;
}

export interface SiteResult extends Footprint {
  requests: number;
  unmeasured: number;
}

export interface SiteApi {
  /** Starts a badge; called by the export script. */
  mount(el: Element, config?: SiteConfig): void;
  /** Measures again and redraws the badges. */
  refresh(): void;
  /** The page so far. */
  measure(mode?: Measure): Measurement;
  calculate: typeof calculate;
  /** Last result of a badge (the first one when no element is given). */
  get(el?: Element): SiteResult | null;
  /**
   * Finds the badges itself: every `[data-gjs-co2]` now and those added
   * later (a single-page app's next page). The standalone script
   * (`SITE_SCRIPT`) calls it; hosts that publish without the badges'
   * inline scripts load that file.
   */
  auto(config?: SiteConfig): void;
}

const EVENT = 'gjs:co2';
const CACHE_PREFIX = 'gjs-co2:green:';

export function create(win: Window): SiteApi {
  const doc = win.document;
  const badges: Array<{ el: Element; cfg: SiteConfig; last: SiteResult | null }> = [];
  let green: boolean | null = null;
  let greenAsked = false;
  let started = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const inEditor = (): boolean => {
    try {
      const fe = win.frameElement;
      return !!fe && (' ' + fe.className + ' ').indexOf(' gjs-frame ') >= 0;
    } catch {
      return false;
    }
  };

  const host = (): string => {
    try {
      return win.location.hostname || '';
    } catch {
      return '';
    }
  };

  const readCache = (days: number): boolean | null => {
    try {
      const raw = JSON.parse(win.localStorage.getItem(CACHE_PREFIX + host()) || 'null');
      if (raw && typeof raw.v === 'boolean' && Date.now() - Number(raw.t) < days * 864e5) return raw.v;
    } catch {
      /* no storage */
    }
    return null;
  };
  const writeCache = (v: boolean) => {
    try {
      win.localStorage.setItem(CACHE_PREFIX + host(), JSON.stringify({ v, t: Date.now() }));
    } catch {
      /* no storage */
    }
  };

  /** Asks the Green Web Foundation once per page (and per `greenCacheDays`). */
  const askGreen = (days: number) => {
    if (greenAsked) return;
    greenAsked = true;
    if (!isPublicHost(host())) {
      green = false;
      return;
    }
    const cached = days > 0 ? readCache(days) : null;
    if (cached !== null) {
      green = cached;
      return;
    }
    void checkGreen(host()).then((v) => {
      green = v;
      if (days > 0) writeCache(v);
      draw();
    });
  };

  const lang = (): string | undefined => doc.documentElement.getAttribute('lang') || win.navigator.language || undefined;

  function draw(): void {
    const cache: Partial<Record<Measure, Measurement>> = {};
    badges.forEach((b) => {
      if (!b.el.isConnected) return;
      const cfg = readConfig(b.el, readDefaults(b.cfg));
      const m = cache[cfg.measure] || (cache[cfg.measure] = measurePage(win, cfg.measure));
      let isGreen = cfg.green === 'yes';
      if (cfg.green === 'auto') {
        const days = Number(b.cfg.greenCacheDays);
        askGreen(Number.isFinite(days) ? days : 7);
        isGreen = green === true;
      }
      const fp = calculate(m.bytes, { model: cfg.model, measure: cfg.measure, green: isGreen });
      const result: SiteResult = { ...fp, requests: m.requests, unmeasured: m.unmeasured };
      const same = b.last && b.last.co2 === result.co2 && b.last.green === result.green && b.last.requests === result.requests;
      b.last = result;
      if (same) return;
      paint(b.el, cfg, fp, m, lang());
      try {
        b.el.dispatchEvent(new (win as any).CustomEvent(EVENT, { bubbles: true, detail: result }));
      } catch {
        /* old browser */
      }
    });
  }

  const readDefaults = (cfg: SiteConfig): BadgeConfig => normalizeConfig(cfg.defaults);

  const schedule = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(draw, ms);
  };

  function start(): void {
    if (started) return;
    started = true;
    const go = () => {
      // After the load event has ended, so the page itself is in the timings.
      schedule(0);
      try {
        const PO = (win as any).PerformanceObserver;
        if (PO) new PO(() => schedule(400)).observe({ type: 'resource', buffered: false });
      } catch {
        /* no observer: the figure of the load stays */
      }
    };
    if (doc.readyState === 'complete') go();
    else win.addEventListener('load', () => setTimeout(go, 0));
  }

  return {
    mount(el, config) {
      if (!el || inEditor()) return;
      for (let i = 0; i < badges.length; i++) if (badges[i].el === el) return;
      badges.push({ el, cfg: config || {}, last: null });
      if (started && doc.readyState === 'complete') schedule(0);
      else start();
    },
    refresh() {
      badges.forEach((b) => (b.last = null));
      draw();
    },
    measure: (mode) => measurePage(win, mode === 'transfer' ? 'transfer' : 'weight'),
    calculate,
    get(el) {
      for (let i = 0; i < badges.length; i++) if (!el || badges[i].el === el) return badges[i].last;
      return null;
    },
    auto(config) {
      if (inEditor()) return;
      const api = this;
      const scan = () => doc.querySelectorAll('[data-gjs-co2]').forEach((el) => api.mount(el, config));
      if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', scan);
      else scan();
      try {
        const MO = (win as any).MutationObserver;
        if (MO) new MO(() => scan()).observe(doc.documentElement, { childList: true, subtree: true });
      } catch {
        /* no observer: the badges of the first page only */
      }
    },
  };
}
