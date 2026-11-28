import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@bao/engine': fileURLToPath(new URL('../packages/engine/src/index.ts', import.meta.url)) },
  },
  // Emulator tests call many functions, each of which starts cold the first time.
  test: { testTimeout: 120_000 },
});
