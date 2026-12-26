// Guards the published package: no runtime dependencies (CO2.js is bundled),
// the version in the code matches package.json, the site runtime is built.
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const errors = [];

const deps = Object.keys(pkg.dependencies || {});
if (deps.length) errors.push(`"dependencies" must be empty (found: ${deps.join(', ')}). Build tools belong to devDependencies.`);

const options = readFileSync(new URL('../src/options.ts', import.meta.url), 'utf8');
const m = /export const VERSION = '([^']+)'/.exec(options);
if (!m) errors.push('VERSION not found in src/options.ts');
else if (m[1] !== pkg.version) errors.push(`VERSION in src/options.ts (${m[1]}) differs from package.json (${pkg.version})`);

const co2 = (pkg.devDependencies || {})['@tgwf/co2'];
const c = /export const CO2JS_VERSION = '([^']+)'/.exec(options);
if (!c) errors.push('CO2JS_VERSION not found in src/options.ts');
else if (c[1] !== co2) errors.push(`CO2JS_VERSION in src/options.ts (${c[1]}) differs from devDependencies["@tgwf/co2"] (${co2})`);

try {
  const gen = readFileSync(new URL('../src/runtime.generated.ts', import.meta.url), 'utf8');
  if (!gen.includes('RUNTIME_JS')) errors.push('src/runtime.generated.ts is empty: run "npm run build:runtime"');
} catch {
  errors.push('src/runtime.generated.ts is missing: run "npm run build:runtime"');
}

if (errors.length) {
  console.error('check-package failed:\n - ' + errors.join('\n - '));
  process.exit(1);
}
console.log('check-package: ok');
