import type { PluginMeta } from './contract';
import { DEFAULT_CONFIG, normalizeConfig, type BadgeConfig } from './core';

export type BadgeVariant = 'badge' | 'card';

export interface Co2Labels {
  /** Block and layer name. */
  blockLabel: string;
  variant: string;
  variantBadge: string;
  variantCard: string;
  text: string;
  details: string;
  showRating: string;
  showIcon: string;
  model: string;
  modelSwd4: string;
  modelSwd3: string;
  model1byte: string;
  measure: string;
  measureWeight: string;
  measureTransfer: string;
  green: string;
  greenAuto: string;
  greenYes: string;
  greenNo: string;
  /** Main line of a new badge; placeholders `{co2}`, `{size}`, `{requests}`, `{rating}`. */
  defaultText: string;
  /** Second line of a new badge ("card" variant). */
  defaultDetails: string;
}

export interface BlockOptions {
  /** Default `'Extra'`. */
  category?: string;
  /** Default from the labels. */
  label?: string;
}

/** Settings of a new badge. `text` / `details` default to the editor's language. */
export interface BadgeDefaults extends Partial<BadgeConfig> {
  variant?: BadgeVariant;
  /** Rating pill (A+ … F). Default true. */
  rating?: boolean;
  /** Leaf icon. Default true. */
  icon?: boolean;
}

export interface Co2Options {
  /** The "Carbon footprint" block. `false` — none (the component type is still there). */
  block?: BlockOptions | false;
  /** Settings of a new badge. */
  defaults?: BadgeDefaults;
  /** Show an estimate of the page in the canvas and write it into the exported HTML. Default true. */
  estimate?: boolean;
  /**
   * The site's domain (`example.com`). The editor asks the Green Web
   * Foundation whether it is hosted green and uses the answer in its
   * estimate for badges with "Green hosting: check automatically".
   */
  domain?: string;
  /** Published pages: days the green hosting answer is kept in the visitor's localStorage; 0 — ask on every page view. Default 7. */
  greenCacheDays?: number;
  /** Label overrides (otherwise from editor.I18n: en/ru/uk). */
  labels?: Partial<Co2Labels>;
  /**
   * Badges carry the runtime (CO2.js) in their export script. Default true.
   * `false` where the host publishes without component scripts and loads
   * the standalone runtime (`SITE_SCRIPT`) on pages with a badge itself.
   */
  inlineScript?: boolean;
}

export interface ResolvedOptions {
  block: { category: string; label: string | null } | false;
  defaults: { config: Partial<BadgeConfig>; variant: BadgeVariant; rating: boolean; icon: boolean };
  estimate: boolean;
  domain: string;
  greenCacheDays: number;
  labels: Partial<Co2Labels>;
  inlineScript: boolean;
}

const str = (v: unknown, def: string): string => (typeof v === 'string' && v.trim() ? v.trim() : def);

/** `https://www.example.com/x` → `www.example.com`. */
export function cleanDomain(v: unknown): string {
  return str(v, '')
    .replace(/^[a-z][a-z\d+.-]*:\/\//i, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .toLowerCase();
}

export function resolveDefaults(d: BadgeDefaults | null | undefined): ResolvedOptions['defaults'] {
  const o = d && typeof d === 'object' ? d : {};
  const n = normalizeConfig(o);
  const config: Partial<BadgeConfig> = { model: n.model, measure: n.measure, green: n.green };
  if (typeof o.text === 'string') config.text = o.text;
  if (typeof o.details === 'string') config.details = o.details;
  return { config, variant: o.variant === 'card' ? 'card' : 'badge', rating: o.rating !== false, icon: o.icon !== false };
}

export function cacheDays(v: unknown): number {
  const n = Number(v);
  return v === '' || v == null || !Number.isFinite(n) || n < 0 ? 7 : n;
}

export function resolveOptions(o: Co2Options = {}): ResolvedOptions {
  return {
    block: o.block === false ? false : { category: str(o.block && o.block.category, 'Extra'), label: (o.block && o.block.label) || null },
    defaults: resolveDefaults(o.defaults),
    estimate: o.estimate !== false,
    domain: cleanDomain(o.domain),
    greenCacheDays: cacheDays(o.greenCacheDays),
    labels: { ...(o.labels || {}) },
    inlineScript: o.inlineScript !== false,
  };
}

export const PLUGIN_ID = 'grapesjs-co2';
/** Version of this package (a test checks it against package.json). */
export const VERSION = '0.1.0';
/** Version of CO2.js (@tgwf/co2) bundled into the plugin and the site runtime. */
export const CO2JS_VERSION = '0.19.0';

export const META: PluginMeta = {
  id: PLUGIN_ID,
  version: VERSION,
  title: 'Carbon footprint (CO2.js)',
  description: 'A badge with the estimated CO2e of a page view, calculated with CO2.js on the published page and in the editor.',
  options: [
    { key: 'estimate', type: 'boolean', default: true, title: 'Estimate in the editor', description: 'Shown in the canvas and written into the exported HTML until the page measures itself.', live: true },
    { key: 'domain', type: 'string', default: '', title: 'Site domain', description: 'example.com — the editor checks it for green hosting (Green Web Foundation).', live: true },
    { key: 'greenCacheDays', type: 'number', default: 7, title: 'Green hosting answer: days in the visitor’s cache', description: '0 — ask on every page view.', live: true, advanced: true },
    {
      key: 'defaults',
      type: 'json',
      default: { model: DEFAULT_CONFIG.model, measure: DEFAULT_CONFIG.measure, green: DEFAULT_CONFIG.green, variant: 'badge', rating: true, icon: true },
      title: 'Settings of a new badge',
      description: '{ "model": "swd4|swd3|1byte", "measure": "weight|transfer", "green": "auto|yes|no", "variant": "badge|card", "rating": true, "icon": true, "text": "…", "details": "…" }',
      live: true,
      advanced: true,
    },
    { key: 'block', type: 'json', default: { category: 'Extra' }, title: 'Badge block', description: '{ "category": "Extra", "label": "…" }, or false.', advanced: true },
    { key: 'labels', type: 'json', default: {}, title: 'Texts', live: true, advanced: true },
    { key: 'inlineScript', type: 'boolean', default: true, title: 'Runtime in the badges’ script', description: 'Off where the host adds the standalone runtime (SITE_SCRIPT) to published pages.', advanced: true },
  ],
};

export function publicOptions(o: ResolvedOptions): Record<string, unknown> {
  return {
    estimate: o.estimate,
    domain: o.domain,
    greenCacheDays: o.greenCacheDays,
    defaults: { ...o.defaults.config, variant: o.defaults.variant, rating: o.defaults.rating, icon: o.defaults.icon },
    block: o.block ? { ...o.block } : false,
    labels: { ...o.labels },
    inlineScript: o.inlineScript,
  };
}
