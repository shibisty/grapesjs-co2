// dist/grapesjs-co2.site.js: the standalone runtime of the published page
// (SITE_SCRIPT, CO2.js inside) as a file, for hosts that load it themselves
// (inlineScript: false) — e.g. from a CDN: …/grapesjs-co2/dist/grapesjs-co2.site.js
import { writeFileSync } from 'node:fs';
import { SITE_SCRIPT } from '../dist/grapesjs-co2.js';

writeFileSync(new URL('../dist/grapesjs-co2.site.js', import.meta.url), SITE_SCRIPT);
console.log(`dist/grapesjs-co2.site.js: ${(SITE_SCRIPT.length / 1024).toFixed(1)} kB`);
