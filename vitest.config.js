import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    setupFiles: ['tests/helpers/setup.js'],
    unstubGlobals: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.js'], // inclui também os módulos que nenhum teste importa
      reporter: ['text', 'html'],
      thresholds: { statements: 95, branches: 95, functions: 95, lines: 95 },
    },
  },
});
