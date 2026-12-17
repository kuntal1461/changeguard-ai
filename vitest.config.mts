import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts', 'scripts/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/core/**/*.ts'],
      exclude: ['src/core/**/*.test.ts', 'src/core/types.ts'],
      // folder-structure.md: core coverage stays at 90% or more
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
    },
  },
});
