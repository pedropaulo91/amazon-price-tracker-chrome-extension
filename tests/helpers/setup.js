import { afterEach, beforeEach, vi } from 'vitest';
import { installDialogSupport } from './dialog.js';
import { createFakeChrome } from './fake-chrome.js';

// Alguns módulos usam `chrome` já ao serem importados, antes de qualquer beforeEach.
globalThis.chrome = createFakeChrome();

beforeEach(() => {
  globalThis.chrome = createFakeChrome();
});

afterEach(() => {
  vi.useRealTimers();
});

if (globalThis.HTMLDialogElement) installDialogSupport(globalThis);
