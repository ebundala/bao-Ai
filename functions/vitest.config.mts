import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@bao/engine': fileURLToPath(new URL('../packages/engine/src/index.ts', import.meta.url)) },
  },
  test: { testTimeout: 30_000 },
});
