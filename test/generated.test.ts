// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { RUNTIME_JS } from '../src/runtime.generated';
// @ts-expect-error plain .mjs build script
import { bundleRuntime } from '../scripts/build-runtime.mjs';

describe('src/runtime.generated.ts', () => {
  it('is up to date with src/site/runtime.ts (run "npm run build:runtime")', async () => {
    expect(await bundleRuntime()).toBe(RUNTIME_JS);
  });
});
