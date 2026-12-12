import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'tests/**/*.test.mjs'],
    coverage: {
      provider: 'v8',
      include: ['frontend/src/schemas/**', 'frontend/src/domain/**'],
      reporter: ['text', 'json-summary'],
    },
  },
});
