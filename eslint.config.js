import js from '@eslint/js';
import vitest from '@vitest/eslint-plugin';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';

const extensionGlobals = { chrome: 'readonly' };

// Cada ambiente declara só as variáveis globais que existem nele; usar qualquer outra
// (ex.: `document` no service worker, `chrome` em um módulo puro) viola `no-undef`.
export default defineConfig([
  globalIgnores(['.claude/', 'coverage/']),
  {
    files: ['**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    rules: {
      eqeqeq: ['error', 'always', { null: 'ignore' }], // `!= null` cobre null e undefined
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
  {
    name: 'armazenamento só via shared/storage.js',
    files: ['src/**/*.js'],
    ignores: ['src/shared/storage.js'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'chrome', property: 'storage', message: 'Use as funções de src/shared/storage.js.' },
      ],
    },
  },
  {
    name: 'módulos compartilhados: sem chrome.* nem DOM',
    files: ['src/shared/**/*.js'],
    languageOptions: { globals: { URL: 'readonly' } },
  },
  {
    name: 'armazenamento: acessa o chrome.storage',
    files: ['src/shared/storage.js'],
    languageOptions: { globals: extensionGlobals },
  },
  {
    name: 'service worker: sem DOM',
    files: ['src/background/**/*.js'],
    languageOptions: { globals: { ...globals.serviceworker, ...extensionGlobals } },
  },
  {
    name: 'popup',
    files: ['src/popup/**/*.js'],
    languageOptions: { globals: { ...globals.browser, ...extensionGlobals } },
  },
  {
    name: 'testes: rodam no Node, com jsdom e um chrome falso',
    files: ['tests/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser, ...extensionGlobals } },
  },
  {
    name: 'testes: regras do Vitest',
    files: ['tests/**/*.test.js'],
    plugins: { vitest },
    rules: {
      ...vitest.configs.recommended.rules,
      'vitest/no-focused-tests': 'error', // impede que um `.only` esquecido entre no commit
    },
  },
]);
