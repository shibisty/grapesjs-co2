import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Editor } from 'grapesjs';
import pkg from '../package.json';
import plugin, { BADGE_TYPE, BLOCK_ID, CO2JS_VERSION, EVENT_ESTIMATE, META, VERSION } from '../src/index';
import { CONTROLS, type PluginControl } from '../src/contract';
import { locales } from '../src/i18n';
import { resolveOptions, cleanDomain } from '../src/options';
import { RUNTIME_JS } from '../src/runtime.generated';
import { createEditor, destroyEditor, tick } from './helpers/editor';

let editor: Editor | null = null;
afterEach(async () => {
  if (editor) await destroyEditor(editor);
  editor = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const controlOf = (ed: Editor): PluginControl => (ed as any)[CONTROLS].get(META.id);

describe('package', () => {
  it('versions match package.json', () => {
    expect(VERSION).toBe(pkg.version);
    expect(META.version).toBe(pkg.version);
    expect(CO2JS_VERSION).toBe(pkg.devDependencies['@tgwf/co2']);
    expect((pkg as any).dependencies).toBeUndefined();
  });

  it('follows the plugin contract', () => {
    expect((plugin as any).meta).toBe(META);
    expect(META.id).toBe(pkg.name);
    const defaults = resolveOptions();
    expect(defaults.estimate).toBe(true);
    expect(defaults.greenCacheDays).toBe(7);
    expect(cleanDomain('https://www.Example.org:8080/path?x')).toBe('www.example.org');
  });

  it('locales have the same keys', () => {
    const keys = Object.keys(locales.en).sort();
    Object.keys(locales).forEach((l) => expect(Object.keys(locales[l]).sort()).toEqual(keys));
  });
});

describe('plugin', () => {
  it('registers the type, the block, the commands and the API', () => {
    editor = createEditor();
    expect(editor.Components.getType(BADGE_TYPE)).toBeTruthy();
    expect(editor.BlockManager.get(BLOCK_ID)).toBeTruthy();
    expect(editor.Commands.has('co2:estimate')).toBe(true);
    expect(editor.Commands.has('co2:add-badge')).toBe(true);
    expect((editor as any).Co2.calculate(1_000_000).rating).toBeTruthy();
    expect(controlOf(editor).meta.id).toBe('grapesjs-co2');
  });

  it('block: false — no block, the type stays', () => {
    editor = createEditor({ block: false });
    expect(editor.BlockManager.get(BLOCK_ID)).toBeFalsy();
    expect(editor.Components.getType(BADGE_TYPE)).toBeTruthy();
  });

  it('a new badge takes the defaults and the language', () => {
    editor = createEditor({ defaults: { variant: 'card', rating: false, green: 'no', model: 'swd3' } }, { i18n: { locale: 'ru', detectLocale: false } });
    const cmp: any = (editor as any).Co2.addBadge();
    const attrs = cmp.getAttributes();
    expect(attrs['data-co2-text']).toBe(locales.ru.defaultText);
    expect(attrs['data-co2-green']).toBe('no');
    expect(attrs['data-co2-model']).toBe('swd3');
    expect(cmp.getClasses()).toEqual(expect.arrayContaining(['gjs-co2', 'gjs-co2--card', 'gjs-co2--no-rating']));
    cmp.set('variant', 'badge');
    cmp.set('rating', true);
    cmp.set('icon', false);
    expect(cmp.getClasses()).toEqual(['gjs-co2', 'gjs-co2--no-icon']);
  });

  it('exports the badge with the estimate, the CSS once and the runtime once', async () => {
    editor = createEditor();
    editor.setComponents('<h1>Hello</h1><div data-gjs-co2></div><p>text</p><div data-gjs-co2 data-co2-green="yes"></div>');
    const est = await (editor as any).Co2.estimate();
    expect(est.bytes).toBeGreaterThan(1000);
    expect(est.requests).toBe(1);
    const html = editor.getHtml().split('<script>')[0];
    const fp = (editor as any).Co2.getFootprint({ green: 'auto' });
    expect(fp.co2).toBeGreaterThan(0);
    expect(html).toContain('data-gjs-co2');
    expect(html).toContain('gjs-co2__text');
    expect(html).toContain(`data-co2-grade="${fp.rating}"`);
    expect(html.match(/gjs-co2__icon--green/g)).toHaveLength(1);
    expect(html).not.toContain('— g');
    const css = editor.getCss()!;
    // Rules of the inner elements survive GrapesJS dropping unused classes.
    expect(css.match(/\.gjs-co2 \.gjs-co2__rating\{/g)).toHaveLength(1);
    ['.gjs-co2 .gjs-co2__icon{', '.gjs-co2 .gjs-co2__details{', '.gjs-co2 .gjs-co2__rating[data-co2-grade="F"]{', '.gjs-co2 .gjs-co2__rating:empty{'].forEach((r) => expect(css).toContain(r));
    const js = editor.getJs();
    expect(js.split(RUNTIME_JS)).toHaveLength(2);
    expect(js).toContain('"greenCacheDays":7');
    // The script really runs: two badges, one runtime.
    const ids = (editor.getWrapper() as any).findType(BADGE_TYPE).map((c: any) => c.getId());
    expect(ids).toHaveLength(2);
    ids.forEach((id: string) => expect(js).toContain(`"${id}"`));
  });

  it('parses its own export back: one component, no children, settings kept', async () => {
    editor = createEditor();
    editor.setComponents('<div data-gjs-co2 class="gjs-co2 gjs-co2--card gjs-co2--no-icon" data-co2-text="{co2} g" data-co2-model="1byte"></div>');
    await (editor as any).Co2.estimate();
    const html = editor.getHtml();
    editor.setComponents(html);
    const list = (editor.getWrapper() as any).findType(BADGE_TYPE);
    expect(list).toHaveLength(1);
    const cmp = list[0];
    expect(cmp.components().length).toBe(0);
    expect(cmp.get('variant')).toBe('card');
    expect(cmp.get('icon')).toBe(false);
    expect(cmp.getAttributes()['data-co2-text']).toBe('{co2} g');
    expect(cmp.getAttributes()['data-co2-model']).toBe('1byte');
    expect(editor.getHtml()).toBe(html);
  });

  it('survives a project save / load', async () => {
    editor = createEditor();
    const cmp: any = (editor as any).Co2.addBadge();
    cmp.set('variant', 'card');
    cmp.addAttributes({ 'data-co2-text': 'x {co2}' });
    const data = JSON.parse(JSON.stringify(editor.getProjectData()));
    expect(JSON.stringify(data)).not.toContain('gjsCo2Rt');
    await destroyEditor(editor);
    editor = createEditor();
    editor.loadProjectData(data);
    const back = (editor.getWrapper() as any).findType(BADGE_TYPE)[0];
    expect(back.get('variant')).toBe('card');
    expect(back.getAttributes()['data-co2-text']).toBe('x {co2}');
    expect(editor.getJs()).toContain('gjsCo2');
  });

  it('estimate: false — dashes, no figures', async () => {
    editor = createEditor({ estimate: false });
    editor.setComponents('<div data-gjs-co2></div>');
    expect(editor.getHtml()).toContain('— g of CO₂e');
    expect((editor as any).Co2.getFootprint()).toBeNull();
  });

  it('options change live through the contract', async () => {
    const fetchSpy = vi.fn(async (..._args: unknown[]) => ({ json: async () => ({ green: true }) }));
    vi.stubGlobal('fetch', fetchSpy);
    editor = createEditor();
    editor.setComponents('<div data-gjs-co2></div>');
    await (editor as any).Co2.estimate();
    const control = controlOf(editor);
    const res = control.setOptions({ domain: 'https://Example.org/', greenCacheDays: 0, block: false });
    expect(res.applied.sort()).toEqual(['domain', 'greenCacheDays']);
    expect(res.reload).toEqual(['block']);
    expect(control.getOptions().domain).toBe('example.org');
    await tick(20);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect((editor as any).Co2.isGreen()).toBe(true);
    expect(editor.getHtml().split('<script>')[0]).toContain('gjs-co2__icon--green');
    expect(editor.getJs()).toContain('"greenCacheDays":0');
    control.setOptions({ defaults: { variant: 'card', text: 'T {co2}' } });
    const cmp: any = (editor as any).Co2.addBadge();
    expect(cmp.get('variant')).toBe('card');
    expect(cmp.getAttributes()['data-co2-text']).toBe('T {co2}');
  });

  it('fires co2:estimate when the page changes', async () => {
    editor = createEditor();
    const seen: any[] = [];
    editor.on(EVENT_ESTIMATE, (e: any) => seen.push(e));
    editor.setComponents('<div data-gjs-co2></div>');
    const a = await (editor as any).Co2.estimate();
    editor.addComponents('<p>' + 'lorem ipsum '.repeat(400) + '</p>');
    const b = await editor.runCommand('co2:estimate');
    expect(b.bytes).toBeGreaterThan(a.bytes);
    expect(seen).toHaveLength(2);
    await (editor as any).Co2.estimate();
    expect(seen).toHaveLength(2);
  });
});

describe('inlineScript: false (the host loads SITE_SCRIPT)', () => {
  it('exports the badges with their figures and no script', async () => {
    editor = createEditor({ inlineScript: false }, { components: '<div data-gjs-co2></div>' });
    await tick(50);
    expect(editor.getJs()).not.toContain('gjsCo2');
    const html = editor.getHtml();
    expect(html).not.toContain('<script');
    expect(html).toContain('data-gjs-co2');
    expect(html).toContain('gjs-co2__text');
  });
});
