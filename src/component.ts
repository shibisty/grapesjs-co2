import type { Editor } from 'grapesjs';
import { ATTR, A_DETAILS, A_GREEN, A_MEASURE, A_MODEL, A_TEXT, CLASS, badgeInner, normalizeConfig, type BadgeConfig, type Footprint, type Measurement } from './core';
import type { BadgeVariant, Co2Labels, ResolvedOptions } from './options';
import { RUNTIME_GLOBAL, RUNTIME_JS } from './runtime.generated';
import type { SiteConfig } from './site/runtime';
import { BADGE_CSS, ICON } from './styles';

export const BADGE_TYPE = 'co2-badge';
export const BLOCK_ID = 'co2-badge';
export const CARD_CLASS = 'gjs-co2--card';
export const NO_RATING_CLASS = 'gjs-co2--no-rating';
export const NO_ICON_CLASS = 'gjs-co2--no-icon';

/** What a badge needs from the plugin. */
export interface BadgeHost {
  labels(): Co2Labels;
  defaults(): ResolvedOptions['defaults'];
  /** The editor's estimate of the page, if any yet. */
  measurement(): Measurement | null;
  footprint(cfg: BadgeConfig): Footprint | null;
  lang(): string | undefined;
  /** Script props of the published page. */
  siteConfig(): SiteConfig;
  /** The badges carry the runtime in their export script (false: the host loads SITE_SCRIPT). */
  inlineScript(): boolean;
  /** A badge appeared in / left the canvas. */
  viewAdded(view: BadgeViewLike): void;
  viewRemoved(view: BadgeViewLike): void;
}

export interface BadgeViewLike {
  paintBadge(): void;
}

/**
 * The badge's export script (GrapesJS `script-export`, with `script-props`):
 * puts the runtime (CO2.js inside) on the page once, then starts the badge.
 * In the canvas there is no script — the view draws the editor's estimate.
 */
export const exportScript = (): string =>
  `function(props){var w=window;if(!w.gjsCo2){${RUNTIME_JS}\nw.gjsCo2=${RUNTIME_GLOBAL}.create(w);}w.gjsCo2.mount(this,props&&props.config);}`;

/**
 * The published page's runtime as a file of its own (CO2.js inside): it finds
 * every badge on the page, also those added later. For hosts that publish
 * the badges without their inline script (`inlineScript: false`) — e.g. a
 * server that adds `<script src="…/co2.js" defer>` to pages with a badge.
 */
export const SITE_SCRIPT: string = `${RUNTIME_JS}\n;(function(w){if(!w.gjsCo2)w.gjsCo2=${RUNTIME_GLOBAL}.create(w);w.gjsCo2.auto();})(window);\n`;

/** The badge's settings as written in its attributes. */
export function configOf(model: any): BadgeConfig {
  const a = model.getAttributes?.() || {};
  return normalizeConfig({ model: a[A_MODEL], measure: a[A_MEASURE], green: a[A_GREEN], text: a[A_TEXT], details: a[A_DETAILS] });
}

/**
 * The carbon badge: `<div data-gjs-co2 class="gjs-co2" data-co2-*>`. Its
 * inner markup is not made of components — the editor writes its estimate
 * there (canvas and exported HTML), the published page its own measurement.
 */
export function addBadgeType(editor: Editor, host: BadgeHost): void {
  const L = host.labels();
  editor.Components.addType(BADGE_TYPE, {
    isComponent: (el: HTMLElement) => (el?.hasAttribute?.(ATTR) ? { type: BADGE_TYPE, components: [] } : false),
    model: {
      defaults: {
        name: L.blockLabel,
        tagName: 'div',
        classes: [CLASS],
        attributes: { [ATTR]: '' },
        droppable: false,
        editable: false,
        variant: 'badge' as BadgeVariant,
        rating: true,
        icon: true,
        'script-export': host.inlineScript() ? exportScript() : '',
        'script-props': host.inlineScript() ? ['config'] : [],
        styles: BADGE_CSS,
        traits: [
          {
            type: 'select',
            name: 'variant',
            label: L.variant,
            changeProp: true,
            options: [
              { id: 'badge', name: L.variantBadge },
              { id: 'card', name: L.variantCard },
            ],
          },
          { type: 'text', name: A_TEXT, label: L.text, placeholder: '{co2} {size} {requests} {rating}' },
          { type: 'text', name: A_DETAILS, label: L.details, placeholder: '{co2} {size} {requests} {rating}' },
          { type: 'checkbox', name: 'rating', label: L.showRating, changeProp: true },
          { type: 'checkbox', name: 'icon', label: L.showIcon, changeProp: true },
          {
            type: 'select',
            name: A_MODEL,
            label: L.model,
            options: [
              { id: 'swd4', name: L.modelSwd4 },
              { id: 'swd3', name: L.modelSwd3 },
              { id: '1byte', name: L.model1byte },
            ],
          },
          {
            type: 'select',
            name: A_MEASURE,
            label: L.measure,
            options: [
              { id: 'weight', name: L.measureWeight },
              { id: 'transfer', name: L.measureTransfer },
            ],
          },
          {
            type: 'select',
            name: A_GREEN,
            label: L.green,
            options: [
              { id: 'auto', name: L.greenAuto },
              { id: 'yes', name: L.greenYes },
              { id: 'no', name: L.greenNo },
            ],
          },
        ],
      },
      init(this: any) {
        const d = host.defaults();
        const labels = host.labels();
        const cls: string[] = this.getClasses?.() || [];
        const attrs = this.getAttributes?.() || {};
        // A stored / pasted badge says what it is by its classes and attributes;
        // a new one takes the plugin's defaults.
        const isNew = !(A_TEXT in attrs);
        const silent = { silent: true };
        if (cls.includes(CARD_CLASS)) this.set('variant', 'card', silent);
        else if (isNew && d.variant === 'card') this.set('variant', 'card', silent);
        if (cls.includes(NO_RATING_CLASS) || (isNew && !d.rating)) this.set('rating', false, silent);
        if (cls.includes(NO_ICON_CLASS) || (isNew && !d.icon)) this.set('icon', false, silent);
        const add: Record<string, string> = {};
        const want: Record<string, string> = {
          [A_TEXT]: d.config.text ?? labels.defaultText,
          [A_DETAILS]: d.config.details ?? labels.defaultDetails,
          [A_MODEL]: d.config.model || 'swd4',
          [A_MEASURE]: d.config.measure || 'weight',
          [A_GREEN]: d.config.green || 'auto',
        };
        Object.keys(want).forEach((k) => {
          if (!(k in attrs)) add[k] = want[k];
        });
        if (Object.keys(add).length) this.addAttributes(add, silent);
        this.on('change:variant change:rating change:icon', this.__syncClasses);
        this.__syncClasses();
      },
      __syncClasses(this: any) {
        const set = (name: string, on: boolean) => {
          const has = (this.getClasses?.() || []).includes(name);
          if (on && !has) this.addClass(name);
          if (!on && has) this.removeClass(name);
        };
        set(CARD_CLASS, this.get('variant') === 'card');
        set(NO_RATING_CLASS, this.get('rating') === false);
        set(NO_ICON_CLASS, this.get('icon') === false);
      },
      /** Exported HTML: the editor's estimate, shown until the page measures itself (and without JS). */
      getInnerHTML(this: any) {
        const cfg = configOf(this);
        return badgeInner(cfg, host.footprint(cfg), host.measurement(), host.lang());
      },
      /** Script props are the plugin's current settings, not stored on the component. */
      __getScriptProps() {
        return { config: host.siteConfig() };
      },
    } as any,
    view: {
      init(this: any) {
        this.listenTo(this.model, 'change:attributes', this.paintBadge);
        host.viewAdded(this);
      },
      onRender(this: any) {
        this.paintBadge();
      },
      paintBadge(this: any) {
        if (!this.el) return;
        const cfg = configOf(this.model);
        const html = badgeInner(cfg, host.footprint(cfg), host.measurement(), host.lang());
        if (this.__co2Html !== html || !this.el.firstChild) {
          this.__co2Html = html;
          this.el.innerHTML = html;
        }
      },
      removed(this: any) {
        host.viewRemoved(this);
      },
    } as any,
  });
}

export function addBadgeBlock(editor: Editor, category: string, label: string): void {
  const bm: any = editor.BlockManager;
  if (bm.get(BLOCK_ID)) return;
  bm.add(BLOCK_ID, {
    label,
    category,
    media: ICON,
    content: { type: BADGE_TYPE },
    select: true,
  });
}
