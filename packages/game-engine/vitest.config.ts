import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/__tests__/**', 'src/index.ts'],
      lines: 95,
      functions: 95,
      branches: 90,
      statements: 95,
      thresholds: {
        lines: 95,
        functions: 95,
        branches: 90,
        statements: 95,
        autoUpdate: false
      }
    }
  }
});
