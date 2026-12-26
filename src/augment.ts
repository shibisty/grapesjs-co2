/**
 * `editor.Co2` in GrapesJS's `Editor` type. Kept out of index.ts; the npm
 * types load it: the build adds `import './augment'` to dist/index.d.ts
 * (scripts/augment-dts.mjs).
 */
import type { Co2Api } from './index';

declare module 'grapesjs' {
  interface Editor {
    Co2?: Co2Api;
  }
}
