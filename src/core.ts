/**
 * What the editor and the published page share: the CO2.js calculation,
 * reading the page weight from the browser's Resource Timing data, and the
 * badge markup. No GrapesJS here — this file is also bundled into the site
 * runtime (src/site/runtime.ts).
 */
import { co2 as CO2, hosting } from '@tgwf/co2';

/** Estimation model of CO2.js. */
export type ModelId = 'swd4' | 'swd3' | '1byte';
/** `weight` — the whole page (a first visit); `transfer` — bytes really sent in this visit (cache counted). */
export type Measure = 'weight' | 'transfer';
/** Green hosting: checked with the Green Web Foundation, or stated by the site's author. */
export type GreenMode = 'auto' | 'yes' | 'no';

export interface BadgeConfig {
  model: ModelId;
  measure: Measure;
  green: GreenMode;
  /** Main line; placeholders `{co2}`, `{size}`, `{requests}`, `{rating}`. */
  text: string;
  /** Second line (the "card" variant); same placeholders. */
  details: string;
}

export interface Measurement {
  /** Bytes of the page and its resources. */
  bytes: number;
  /** Requests counted (the page included). */
  requests: number;
  /** Resources whose size the browser hides (cross-origin without `Timing-Allow-Origin`). */
  unmeasured: number;
}

export interface Footprint {
  /** Grams of CO2e. */
  co2: number;
  /** `A+` … `F` (Sustainable Web Design models), otherwise null. */
  rating: string | null;
  bytes: number;
  green: boolean;
  model: ModelId;
  measure: Measure;
}

export const ATTR = 'data-gjs-co2';
export const A_TEXT = 'data-co2-text';
export const A_DETAILS = 'data-co2-details';
export const A_MODEL = 'data-co2-model';
export const A_MEASURE = 'data-co2-measure';
export const A_GREEN = 'data-co2-green';
/** On the rating pill: the rating shown (`A+` … `F`). */
export const A_GRADE = 'data-co2-grade';

export const CLASS = 'gjs-co2';
export const GREEN_CLASS = 'gjs-co2__icon--green';

export const MODELS: ModelId[] = ['swd4', 'swd3', '1byte'];
export const MEASURES: Measure[] = ['weight', 'transfer'];
export const GREEN_MODES: GreenMode[] = ['auto', 'yes', 'no'];

export const DEFAULT_CONFIG: BadgeConfig = {
  model: 'swd4',
  measure: 'weight',
  green: 'auto',
  text: '{co2} g of CO₂e per page view',
  details: '{size} · requests: {requests}',
};

const oneOf = <T extends string>(v: unknown, list: T[], def: T): T => (list.indexOf(v as T) >= 0 ? (v as T) : def);

/** A config from anything: unknown values fall back to `base`. */
export function normalizeConfig(v: Partial<Record<keyof BadgeConfig, unknown>> | null | undefined, base: BadgeConfig = DEFAULT_CONFIG): BadgeConfig {
  const o = v || {};
  return {
    model: oneOf(o.model, MODELS, base.model),
    measure: oneOf(o.measure, MEASURES, base.measure),
    green: oneOf(o.green, GREEN_MODES, base.green),
    text: typeof o.text === 'string' ? o.text : base.text,
    details: typeof o.details === 'string' ? o.details : base.details,
  };
}

/** The config written on a badge element (`data-co2-*`). */
export function readConfig(el: Element, base: BadgeConfig = DEFAULT_CONFIG): BadgeConfig {
  const a = (n: string) => (el.hasAttribute(n) ? el.getAttribute(n) : undefined);
  return normalizeConfig({ model: a(A_MODEL), measure: a(A_MEASURE), green: a(A_GREEN), text: a(A_TEXT), details: a(A_DETAILS) }, base);
}

/* ------------------------------------------------------------ CO2.js */

const engines: Partial<Record<ModelId, InstanceType<typeof CO2>>> = {};
function engine(model: ModelId): InstanceType<typeof CO2> {
  let e = engines[model];
  if (!e) {
    e =
      model === '1byte'
        ? new CO2({ model: '1byte' })
        : new CO2({ model: 'swd', version: model === 'swd3' ? 3 : 4, rating: true });
    engines[model] = e;
  }
  return e;
}

/**
 * Emissions of moving `bytes` over the network, by CO2.js.
 * `weight` uses `perVisit()` (a page view; the Sustainable Web Design v3
 * model adds its returning-visitor assumptions), `transfer` uses `perByte()`.
 * The OneByte model has `perByte()` only and no rating.
 */
export function calculate(bytes: number, opts: { model?: ModelId; measure?: Measure; green?: boolean } = {}): Footprint {
  const model = oneOf(opts.model, MODELS, 'swd4');
  const measure = oneOf(opts.measure, MEASURES, 'weight');
  const green = opts.green === true;
  const n = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  const out: Footprint = { co2: 0, rating: null, bytes: n, green, model, measure };
  if (n < 1) return out;
  const e = engine(model);
  const res = model !== '1byte' && measure === 'weight' ? e.perVisit(n, green) : e.perByte(n, green);
  if (typeof res === 'number') out.co2 = res;
  else if (res) {
    out.co2 = Number(res.total) || 0;
    out.rating = typeof res.rating === 'string' ? res.rating : null;
  }
  return out;
}

/** Host names the Green Web Foundation cannot know: local and numeric ones. */
export function isPublicHost(host: string): boolean {
  const h = String(host || '').trim().toLowerCase();
  if (!h || h.indexOf('.') < 0) return false;
  if (/^[\d.]+$/.test(h) || h.indexOf(':') >= 0) return false;
  return !/(^|\.)(localhost|local|test|example|invalid|internal|lan)$/.test(h);
}

/** Green hosting check of CO2.js (Green Web Foundation API); false when it fails. */
export function checkGreen(domain: string): Promise<boolean> {
  if (!isPublicHost(domain)) return Promise.resolve(false);
  try {
    // Typed here: Deno (JSR) reads the package's own types, not src/co2js.d.ts.
    const h: any = hosting;
    const check: (domain: string) => Promise<boolean> = typeof h === 'function' ? h : h.check;
    return check(domain).then(
      (v: boolean) => v === true,
      () => false,
    );
  } catch {
    return Promise.resolve(false);
  }
}

/* ------------------------------------------------------- measurement */

interface TimingEntry {
  name?: string;
  transferSize?: number;
  encodedBodySize?: number;
  decodedBodySize?: number;
}

const GREENCHECK_HOST = 'api.thegreenwebfoundation.org';

/** Bytes of one Resource Timing entry; -1 when the browser gives no size. */
export function entryBytes(e: TimingEntry, measure: Measure): number {
  const t = Number(e.transferSize) || 0;
  const enc = Number(e.encodedBodySize) || 0;
  const dec = Number(e.decodedBodySize) || 0;
  if (!t && !enc && !dec) return -1;
  // `transfer`: what went over the wire now (0 for a cache hit).
  if (measure === 'transfer') return t;
  // `weight`: the size of the resource, cached or not.
  return Math.max(t, enc) || dec;
}

/** Sums entries. For `weight` several entries of one URL count once (the largest). */
export function sumEntries(entries: TimingEntry[], measure: Measure): Measurement {
  const out: Measurement = { bytes: 0, requests: 0, unmeasured: 0 };
  const sizes: Record<string, number> = {};
  const names: string[] = [];
  entries.forEach((e, i) => {
    const name = e.name || '#' + i;
    if (name.indexOf('//' + GREENCHECK_HOST + '/') >= 0) return;
    const key = measure === 'transfer' ? name + '#' + i : name;
    const b = entryBytes(e, measure);
    if (!(key in sizes)) {
      names.push(key);
      sizes[key] = b;
    } else if (b > sizes[key]) sizes[key] = b;
  });
  names.forEach((k) => {
    out.requests++;
    if (sizes[k] < 0) out.unmeasured++;
    else out.bytes += sizes[k];
  });
  return out;
}

/** The page of `win` and everything it has loaded so far (Navigation + Resource Timing). */
export function measurePage(win: Window, measure: Measure): Measurement {
  let entries: TimingEntry[] = [];
  try {
    const p = win.performance;
    const nav = (p.getEntriesByType('navigation') as unknown as TimingEntry[]).slice(0, 1);
    entries = nav.concat(p.getEntriesByType('resource') as unknown as TimingEntry[]);
  } catch {
    /* no Performance API */
  }
  return sumEntries(entries, measure);
}

/* ------------------------------------------------------------ format */

function number(v: number, lang: string | undefined, opts: Intl.NumberFormatOptions): string {
  try {
    return new Intl.NumberFormat(lang || undefined, opts).format(v);
  } catch {
    try {
      return new Intl.NumberFormat(undefined, opts).format(v);
    } catch {
      return String(v);
    }
  }
}

/** Grams: three significant digits from 1 g, two below (`0.12`, `0.0041`, `1.35`). */
export function formatCo2(grams: number, lang?: string): string {
  const g = Number.isFinite(grams) && grams > 0 ? grams : 0;
  if (!g) return '0';
  return number(g, lang, { maximumSignificantDigits: g >= 1 ? 3 : 2 });
}

/** `512 B`, `340 kB`, `1.2 MB` (decimal units, as in the Sustainable Web Design model). */
export function formatBytes(bytes: number, lang?: string): string {
  const b = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (b < 1000) return number(Math.round(b), lang, {}) + ' B';
  if (b < 1e6) return number(b / 1e3, lang, { maximumFractionDigits: b < 1e4 ? 1 : 0 }) + ' kB';
  if (b < 1e9) return number(b / 1e6, lang, { maximumFractionDigits: b < 1e8 ? 1 : 0 }) + ' MB';
  return number(b / 1e9, lang, { maximumFractionDigits: 2 }) + ' GB';
}

export const escapeHtml = (s: string): string =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** Values of the placeholders; a dash while nothing is measured. */
export function placeholders(fp: Footprint | null, m: Measurement | null, lang?: string): Record<string, string> {
  return {
    co2: fp ? formatCo2(fp.co2, lang) : '—',
    size: m ? formatBytes(m.bytes, lang) : '—',
    requests: m ? number(m.requests, lang, {}) : '—',
    rating: (fp && fp.rating) || '',
  };
}

export function fill(template: string, values: Record<string, string>): string {
  return String(template || '').replace(/\{(\w+)\}/g, (all, k: string) => (Object.prototype.hasOwnProperty.call(values, k) ? values[k] : all));
}

const leaf = (green: boolean): string =>
  `<svg class="gjs-co2__icon${green ? ' ' + GREEN_CLASS : ''}" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19c0-8 5-13 15-14c0 9-4 15-12 15a5 5 0 0 1-3-1z"/><path d="M4 21c2-6 6-10 11-12"/></svg>`;

/** Inner markup of a badge. */
export function badgeInner(cfg: BadgeConfig, fp: Footprint | null, m: Measurement | null, lang?: string): string {
  const v = placeholders(fp, m, lang);
  const details = fill(cfg.details, v).trim();
  return (
    leaf(!!(fp && fp.green)) +
    `<span class="gjs-co2__rating"${v.rating ? ` ${A_GRADE}="${escapeHtml(v.rating)}"` : ''}>${escapeHtml(v.rating)}</span>` +
    '<span class="gjs-co2__body">' +
    `<span class="gjs-co2__text">${escapeHtml(fill(cfg.text, v))}</span>` +
    (details ? `<span class="gjs-co2__details">${escapeHtml(details)}</span>` : '') +
    '</span>'
  );
}

/** Draws the badge into its element. */
export function paint(el: Element, cfg: BadgeConfig, fp: Footprint | null, m: Measurement | null, lang?: string): void {
  el.innerHTML = badgeInner(cfg, fp, m, lang);
}
