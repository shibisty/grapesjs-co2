import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    target: 'es2019',
    sourcemap: true,
    lib: {
      entry: 'src/index.ts',
      name: 'grapesjsCo2',
      formats: ['es', 'umd'],
      fileName: (format) => (format === 'es' ? 'grapesjs-co2.js' : 'grapesjs-co2.umd.cjs'),
    },
    rollupOptions: {
      external: ['grapesjs'],
      output: { globals: { grapesjs: 'grapesjs' }, exports: 'named' },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.ts'],
    testTimeout: 20000,
  },
});
