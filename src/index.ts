import type { Editor } from 'grapesjs';
import { assignOptions, definePlugin, registerControl } from './contract';
import { BADGE_TYPE, BLOCK_ID, SITE_SCRIPT, addBadgeBlock, addBadgeType, exportScript, type BadgeHost, type BadgeViewLike } from './component';
import { ATTR, calculate, checkGreen, type BadgeConfig, type Footprint, type GreenMode, type Measure, type ModelId } from './core';
import { estimatePage, type PageEstimate } from './estimate';
import { getLabels, registerMessages } from './i18n';
import { CO2JS_VERSION, META, VERSION, cacheDays, cleanDomain, publicOptions, resolveDefaults, resolveOptions, type Co2Labels, type Co2Options } from './options';

export type { Co2Options, Co2Labels, BlockOptions, BadgeDefaults, BadgeVariant } from './options';
export type { BadgeConfig, Footprint, Measurement, ModelId, Measure, GreenMode } from './core';
export type { PageEstimate } from './estimate';
export type { SiteApi, SiteConfig, SiteResult } from './site/runtime';
export { calculate, checkGreen, formatCo2, formatBytes, measurePage, DEFAULT_CONFIG } from './core';
export { estimatePage } from './estimate';
export { exportScript, SITE_SCRIPT };
export { BADGE_TYPE, BLOCK_ID, ATTR, META, VERSION, CO2JS_VERSION };

/** Runs the estimate now. */
export const CMD_ESTIMATE = 'co2:estimate';
/** Adds a badge into the selected component (or the page). */
export const CMD_ADD = 'co2:add-badge';
/** Editor event: a new estimate of the page, `(estimate: PageEstimate)`. */
export const EVENT_ESTIMATE = 'co2:estimate';

/** `editor.Co2`. */
export interface Co2Api {
  /** Estimates the page in the canvas now. */
  estimate(): Promise<PageEstimate>;
  /** The last estimate, if any. */
  getEstimate(): PageEstimate | null;
  /** CO2.js: emissions of `bytes` (grams of CO2e, rating). */
  calculate(bytes: number, opts?: { model?: ModelId; measure?: Measure; green?: boolean }): Footprint;
  /** Footprint of the page in the canvas for a badge's settings (from the last estimate). */
  getFootprint(opts?: { model?: ModelId; measure?: Measure; green?: GreenMode | boolean }): Footprint | null;
  /** CO2.js green hosting check (Green Web Foundation API). */
  checkGreen(domain: string): Promise<boolean>;
  /** Whether the `domain` option is hosted green (null — not known yet / no domain). */
  isGreen(): boolean | null;
  /** Adds a badge into `target`, the selected component, or the page. */
  addBadge(target?: any): any;
}

function grapesjsCo2(editor: Editor, options: Co2Options = {}): void {
  const opts = resolveOptions(options);
  registerMessages(editor);
  const labels = (): Co2Labels => getLabels(editor, opts.labels);
  const views = new Set<BadgeViewLike>();
  const offs: Array<() => void> = [];
  const on = (ev: string, fn: (...a: any[]) => void) => {
    editor.on(ev, fn);
    offs.push(() => editor.off(ev, fn));
  };
  let last: PageEstimate | null = null;
  let green: boolean | null = null;
  let destroyed = false;
  let measuring = false;
  let seq = 0;
  let soon: ReturnType<typeof setTimeout> | undefined;
  let late: ReturnType<typeof setTimeout> | undefined;

  const repaint = () => views.forEach((v) => v.paintBadge());

  /* --------------------------------------------------------- estimate */

  const run = async (): Promise<PageEstimate> => {
    const id = ++seq;
    // The page's code is read before the first await: badges are exported
    // without figures meanwhile, so the estimate does not depend on itself.
    measuring = true;
    let pending: Promise<PageEstimate>;
    try {
      pending = estimatePage(editor);
    } finally {
      measuring = false;
    }
    const est = await pending;
    if (destroyed || id !== seq) return last || est;
    const changed = !last || last.bytes !== est.bytes || last.requests !== est.requests || last.unmeasured !== est.unmeasured;
    last = est;
    if (changed) {
      repaint();
      editor.trigger(EVENT_ESTIMATE, est);
    }
    return est;
  };

  /** After a change: soon, and once more when late images have arrived. */
  const schedule = (ms = 700) => {
    if (!opts.estimate || !views.size || destroyed) return;
    clearTimeout(soon);
    clearTimeout(late);
    soon = setTimeout(() => void run(), ms);
    late = setTimeout(() => void run(), ms + 3000);
  };

  /* ---------------------------------------------------- green hosting */

  let greenFor = '';
  const refreshGreen = () => {
    const domain = opts.domain;
    if (domain === greenFor) return;
    greenFor = domain;
    green = null;
    repaint();
    if (!domain) return;
    void checkGreen(domain).then((v) => {
      if (destroyed || greenFor !== domain) return;
      green = v;
      repaint();
    });
  };

  const isGreen = (mode: GreenMode | boolean | undefined): boolean => mode === true || mode === 'yes' || (mode === 'auto' && green === true);

  const footprint = (cfg: { model?: ModelId; measure?: Measure; green?: GreenMode | boolean }): Footprint | null =>
    opts.estimate && last && !measuring ? calculate(last.bytes, { model: cfg.model, measure: cfg.measure, green: isGreen(cfg.green) }) : null;

  /* -------------------------------------------------------- component */

  const host: BadgeHost = {
    labels,
    defaults: () => opts.defaults,
    measurement: () => (opts.estimate && !measuring ? last : null),
    footprint: (cfg: BadgeConfig) => footprint(cfg),
    lang() {
      try {
        const l = editor.Canvas.getDocument()?.documentElement.getAttribute('lang');
        if (l) return l;
      } catch {
        /* no canvas yet */
      }
      return (editor as any).I18n?.getLocale?.() || undefined;
    },
    siteConfig: () => ({ greenCacheDays: opts.greenCacheDays }),
    inlineScript: () => opts.inlineScript,
    viewAdded(v) {
      views.add(v);
      schedule(300);
    },
    viewRemoved(v) {
      views.delete(v);
    },
  };

  addBadgeType(editor, host);
  if (opts.block) addBadgeBlock(editor, opts.block.category, opts.block.label || labels().blockLabel);

  const addBadge = (target?: any): any => {
    const parent = target || editor.getSelected() || editor.getWrapper();
    if (!parent) return null;
    const droppable = parent.get?.('droppable') !== false && typeof parent.append === 'function';
    const into = droppable ? parent : parent.parent?.() || editor.getWrapper();
    const added = into.append({ type: BADGE_TYPE }, droppable ? {} : { at: parent.index() + 1 });
    const cmp = Array.isArray(added) ? added[0] : added;
    if (cmp) {
      editor.select(cmp);
      try {
        (editor.Canvas as any).scrollTo?.(cmp);
      } catch {
        /* not rendered */
      }
    }
    return cmp || null;
  };

  editor.Commands.add(CMD_ESTIMATE, { run: () => run() });
  editor.Commands.add(CMD_ADD, { run: (_ed: Editor, _s: unknown, o: { target?: any } = {}) => addBadge(o.target) });

  /* ---------------------------------------------------------- options */

  const offControl = registerControl(editor, META, () => publicOptions(opts), (patch) => {
    const p: Record<string, unknown> = { ...patch };
    if ('domain' in p) p.domain = cleanDomain(p.domain);
    if ('greenCacheDays' in p) p.greenCacheDays = cacheDays(p.greenCacheDays);
    if ('estimate' in p) p.estimate = p.estimate !== false;
    if ('defaults' in p) {
      opts.defaults = resolveDefaults(p.defaults as any);
      delete p.defaults;
    }
    assignOptions(opts as unknown as Record<string, unknown>, p);
    if ('domain' in patch) refreshGreen();
    if ('estimate' in patch) {
      repaint();
      schedule(0);
    }
  });

  /* ------------------------------------------------------------ start */

  on('update', () => schedule());
  on('canvas:frame:load page:select', () => schedule(300));
  // i18n:locale fires before the locale is switched.
  on('i18n:locale i18n:update', () => setTimeout(repaint, 0));

  editor.onReady(() => {
    refreshGreen();
    schedule(300);
  });

  editor.on('destroy', () => {
    destroyed = true;
    clearTimeout(soon);
    clearTimeout(late);
    offControl();
    offs.splice(0).forEach((f) => f());
    views.clear();
  });

  const api: Co2Api = {
    estimate: () => run(),
    getEstimate: () => last,
    calculate,
    getFootprint: (o = {}) => footprint(o),
    checkGreen,
    isGreen: () => green,
    addBadge,
  };
  (editor as any).Co2 = api;
}

const plugin = definePlugin(grapesjsCo2, META);
export default plugin;
