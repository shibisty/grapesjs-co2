# grapesjs-co2

A carbon footprint badge for the sites you build with [GrapesJS](https://grapesjs.com).
The plugin adds a **Carbon footprint** component: on the published page it measures
what the page really loaded and shows the estimated CO₂e of a page view, calculated
with [CO2.js](https://developers.thegreenwebfoundation.org/co2js/overview/) by the
Green Web Foundation (Sustainable Web Design model, rating A+ … F). In the editor the
badge shows an estimate of the page being edited.

- Component `co2-badge` + block (category "Extra"), two looks: badge and card.
- Published page: real page weight from the browser's Resource Timing data, CO2.js
  (`perVisit` / `perByte`), optional green hosting check (Green Web Foundation API).
- Editor: live estimate in the canvas (exported code, gzip + resources the canvas
  loaded); the estimate is also written into the exported HTML, so the badge has a
  figure without JavaScript and before the page has measured itself.
- CO2.js is bundled (v0.19.0) — no CDN, no extra requests for the library.
- UI in English, Russian, Ukrainian. Works with grapesjs-plugins-manager (plugin contract v1).

## Install

```sh
npm i grapesjs-co2
```

```js
import grapesjs from 'grapesjs';
import grapesjsCo2 from 'grapesjs-co2';

const editor = grapesjs.init({
  container: '#gjs',
  plugins: [grapesjsCo2],
  pluginsOpts: {
    [grapesjsCo2]: { domain: 'example.com' },
  },
});
```

Without a bundler (the plugin registers itself as `'grapesjs-co2'`):

```html
<script src="https://cdn.jsdelivr.net/npm/grapesjs@0.21.13/dist/grapes.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/grapesjs-co2/dist/grapesjs-co2.umd.js"></script>
<script>
  grapesjs.init({ container: '#gjs', plugins: ['grapesjs-co2'], pluginsOpts: { 'grapesjs-co2': {} } });
</script>
```

## The badge

```html
<div data-gjs-co2 class="gjs-co2"
     data-co2-text="{co2} g of CO₂e per page view"
     data-co2-details="{size} · requests: {requests}"
     data-co2-model="swd4" data-co2-measure="weight" data-co2-green="auto"></div>
```

| Setting (trait) | Attribute / class | Values |
| --- | --- | --- |
| Variant | class `gjs-co2--card` | `badge` (default), `card` (bigger, with the details line) |
| Text | `data-co2-text` | placeholders `{co2}` (grams), `{size}`, `{requests}`, `{rating}` |
| Details | `data-co2-details` | second line of the card; same placeholders |
| Rating / Icon | classes `gjs-co2--no-rating`, `gjs-co2--no-icon` | show or hide the A+ … F pill and the leaf |
| Model | `data-co2-model` | `swd4` — Sustainable Web Design v4 (default), `swd3`, `1byte` (no rating) |
| Count | `data-co2-measure` | `weight` — the whole page, as on a first visit (default); `transfer` — only what was sent in this visit (cached files count as 0) |
| Green hosting | `data-co2-green` | `auto` — ask the Green Web Foundation (default), `yes`, `no` |

The badge inherits the text colour and the font of the page; style it in the Style
Manager like any other element.

### What the published page does

The exported script (GrapesJS component script, `editor.getJs()`) carries the runtime
once per page, whatever the number of badges. After the `load` event it sums the page
and its resources (`transferSize` / `encodedBodySize`), calculates the emissions with
CO2.js and redraws the badge; resources loaded later (lazy images) update it.

```js
window.gjsCo2.get();        // { co2, rating, bytes, green, model, measure, requests, unmeasured }
window.gjsCo2.measure();    // { bytes, requests, unmeasured }
window.gjsCo2.refresh();
document.addEventListener('gjs:co2', (e) => console.log(e.detail)); // fired by a badge when its figure changes
```

#### A host that adds the runtime itself

A server that publishes pages without component scripts (a sanitizer that drops
`<script>`) sets `inlineScript: false`: the badges are exported with their markup and
the editor's figure only, and the server adds the standalone runtime to pages that
have a badge — `dist/grapesjs-co2.site.js`, also exported as the string `SITE_SCRIPT`.
It finds every `[data-gjs-co2]` on the page, also badges added later (a single-page
app's next page): `<script src="…/grapesjs-co2.site.js" defer></script>`.
Luna does this (luna-pages serves it as `/runtime/co2.js`).

Good to know:

- **Cross-origin files** (fonts, CDN scripts, images from another domain) report no size
  unless their server sends `Timing-Allow-Origin`; they are counted in `unmeasured`
  and not in the figure.
- **`auto` green hosting** sends one request with the site's host name from the visitor's
  browser to `api.thegreenwebfoundation.org`; the answer is kept in `localStorage` for
  `greenCacheDays` days. Choose `yes` / `no` to make no request at all. Local hosts are
  never checked.
- The figure is an **estimate** of the emissions of data transfer (data centre, network,
  device), not a measurement of the site's whole footprint — see the
  [CO2.js models](https://developers.thegreenwebfoundation.org/co2js/models/).

## Options

| Option | Default | |
| --- | --- | --- |
| `estimate` | `true` | Estimate in the editor (canvas and exported HTML). `false` — a dash until the page measures itself. |
| `domain` | `''` | The site's domain. The editor checks it for green hosting and uses the answer in its estimate for badges with `auto`. |
| `greenCacheDays` | `7` | Published pages: days the green hosting answer stays in the visitor's `localStorage`; `0` — ask on every page view. |
| `defaults` | `{}` | Settings of a new badge: `{ model, measure, green, variant, rating, icon, text, details }`. |
| `block` | `{ category: 'Extra' }` | `{ category, label }`, or `false` for no block. |
| `labels` | `{}` | Text overrides (see `Co2Labels`). |
| `inlineScript` | `true` | The badges carry the runtime in their export script. `false` — the host loads `grapesjs-co2.site.js` (see above). |

`estimate`, `domain`, `greenCacheDays`, `defaults` and `labels` can be changed while the
editor runs (grapesjs-plugins-manager's settings form).

## API

```js
const co2 = editor.Co2;
await co2.estimate();           // { bytes, requests, unmeasured, document, resources, gzip }
co2.getEstimate();              // the last one
co2.getFootprint({ green: 'yes' }); // { co2, rating, … } of the page in the canvas
co2.calculate(1_500_000, { model: 'swd4', measure: 'weight', green: false }); // CO2.js
await co2.checkGreen('example.com');
co2.addBadge();                 // into the selected component, or the page
```

Commands `co2:estimate`, `co2:add-badge`; editor event `co2:estimate`.

The package also exports `calculate`, `checkGreen`, `measurePage`, `formatCo2`,
`formatBytes`, `estimatePage`, `SITE_SCRIPT`, `META`, `VERSION`, `CO2JS_VERSION`.

## Development

```sh
npm i
npm run dev        # demo page
npm test
npm run build      # rebuilds the site runtime (src/runtime.generated.ts), then the package
```

`src/site/runtime.ts` is the code of the published page. `npm run build:runtime`
bundles it with CO2.js into `src/runtime.generated.ts`; a test fails when the generated
file is out of date.

## More GrapesJS plugins of this family

They work together in one editor; take any of them on their own or all at once:

<!-- family:start — generated by `node repos.mjs readme` -->

| Plugin | What it does | Links |
| --- | --- | --- |
| **[grapesjs-plugins-manager](https://www.npmjs.com/package/grapesjs-plugins-manager)** | Switches plugins on/off, installs plugins from zip archives, edits plugin options live. | [npm](https://www.npmjs.com/package/grapesjs-plugins-manager) · [JSR](https://jsr.io/@shibisty/grapesjs-plugins-manager) · [GitHub](https://github.com/shibisty/grapesjs-plugins-manager) |
| **[grapesjs-sidebar-tools](https://www.npmjs.com/package/grapesjs-sidebar-tools)** | Dockable panels (Styles, Settings, Layers, Blocks, other plugins' views), device bar with size and zoom, document workspace with tabs. | [npm](https://www.npmjs.com/package/grapesjs-sidebar-tools) · [JSR](https://jsr.io/@shibisty/grapesjs-sidebar-tools) · [GitHub](https://github.com/shibisty/grapesjs-sidebar-tools) |
| **[grapesjs-site-pages](https://www.npmjs.com/package/grapesjs-site-pages)** | Pages, layouts, templates and linked components; per-page undo, copy/paste between pages, ZIP export/import, local storage or a REST server. | [npm](https://www.npmjs.com/package/grapesjs-site-pages) · [JSR](https://jsr.io/@shibisty/grapesjs-site-pages) · [GitHub](https://github.com/shibisty/grapesjs-pages) |
| **[grapesjs-blueprints](https://www.npmjs.com/package/grapesjs-blueprints)** | Visual scripts (node graphs compiled to plain JS), JavaScript and CSS of the site, CDN libraries. | [npm](https://www.npmjs.com/package/grapesjs-blueprints) · [JSR](https://jsr.io/@shibisty/grapesjs-blueprints) · [GitHub](https://github.com/shibisty/grapesjs-blueprints) |
| **[grapesjs-storage](https://www.npmjs.com/package/grapesjs-storage)** | Custom fields: templates of typed fields and the content records that fill them. | [npm](https://www.npmjs.com/package/grapesjs-storage) · [JSR](https://jsr.io/@shibisty/grapesjs-storage) · [GitHub](https://github.com/shibisty/grapesjs-storage) |
| **[grapesjs-forms](https://www.npmjs.com/package/grapesjs-forms)** | A form editor of its own; forms styled by the site's CSS, submissions to a REST API. | [npm](https://www.npmjs.com/package/grapesjs-forms) · [JSR](https://jsr.io/@shibisty/grapesjs-forms) · [GitHub](https://github.com/shibisty/grapesjs-forms) |
| **[grapesjs-fonts](https://www.npmjs.com/package/grapesjs-fonts)** | Fonts from Google Fonts, Fontshare, Fontsource and Bunny Fonts (Style Manager, text toolbar). | [npm](https://www.npmjs.com/package/grapesjs-fonts) · [JSR](https://jsr.io/@shibisty/grapesjs-fonts) · [GitHub](https://github.com/shibisty/grapesjs-fonts) |
| **[grapesjs-cloud-assets](https://www.npmjs.com/package/grapesjs-cloud-assets)** | Media from Dropbox, Google Drive, OneDrive, Box and S3-compatible storages. | [npm](https://www.npmjs.com/package/grapesjs-cloud-assets) · [JSR](https://jsr.io/@shibisty/grapesjs-cloud-assets) · [GitHub](https://github.com/shibisty/grapes-cloud) |
| **[grapesjs-darkreader](https://www.npmjs.com/package/grapesjs-darkreader)** | A generated dark or light theme of the site (Dark Reader), a theme toggle for visitors. | [npm](https://www.npmjs.com/package/grapesjs-darkreader) · [JSR](https://jsr.io/@shibisty/grapesjs-darkreader) · [GitHub](https://github.com/shibisty/grapesjs-darkreader) |
| **[grapesjs-context-menu](https://www.npmjs.com/package/grapesjs-context-menu)** | Right-click menu in the canvas and the Layer Manager, clickable hierarchy badge. | [npm](https://www.npmjs.com/package/grapesjs-context-menu) · [JSR](https://jsr.io/@shibisty/grapesjs-context-menu) · [GitHub](https://github.com/shibisty/grapesjs-context-menu) |
| **[grapesjs-export-jsx](https://www.npmjs.com/package/grapesjs-export-jsx)** | Exports the page as a React component (JSX + CSS). | [npm](https://www.npmjs.com/package/grapesjs-export-jsx) · [JSR](https://jsr.io/@shibisty/grapesjs-export-jsx) · [GitHub](https://github.com/shibisty/grapesjs-react) |
| **[grapesjs-ruler](https://www.npmjs.com/package/grapesjs-ruler)** | Rulers around the canvas, crosshair, draggable guides. | [npm](https://www.npmjs.com/package/grapesjs-ruler) · [JSR](https://jsr.io/@shibisty/grapesjs-ruler) · [GitHub](https://github.com/shibisty/grapesjs-ruler) |
| **[grapesjs-accessibility](https://www.npmjs.com/package/grapesjs-accessibility)** | the All in One Accessibility® widget | [npm](https://www.npmjs.com/package/grapesjs-accessibility) · [JSR](https://jsr.io/@shibisty/grapesjs-accessibility) · [GitHub](https://github.com/shibisty/grapesjs-accessibility) |
| **grapesjs-co2** (this one) | a carbon footprint badge for the sites you build | [npm](https://www.npmjs.com/package/grapesjs-co2) · [JSR](https://jsr.io/@shibisty/grapesjs-co2) |

Built on them: **[luna-studio](https://github.com/shibisty/luna-studio)** — the site editor with all these plugins as a local app: a site kept as a folder at localhost, archive export, editing a Luna dashboard's site directly; with an MCP server, so Claude can build the site in the editor.

<!-- family:end -->

## Licence

MIT. Bundles [CO2.js](https://github.com/thegreenwebfoundation/co2.js) (Apache-2.0) with
its average grid intensity data (Ember, CC BY-SA 4.0) — see
[THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md).
