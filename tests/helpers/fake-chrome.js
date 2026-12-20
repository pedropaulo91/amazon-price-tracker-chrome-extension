// Versão em memória das APIs chrome.* usadas pela extensão.

import { vi } from 'vitest';

function createFakeEvent() {
  const listeners = [];
  return {
    addListener: (listener) => listeners.push(listener),
    /** Dispara o evento e devolve o retorno de cada ouvinte. */
    emit: (...args) => listeners.map((listener) => listener(...args)),
  };
}

// Como no navegador, os dados são copiados ao gravar e ao ler: alterar um objeto lido não altera o armazenamento.
function createFakeStorage() {
  const data = {};
  const onChanged = createFakeEvent();
  return {
    onChanged,
    local: {
      get: vi.fn(async (key) => (key in data ? { [key]: structuredClone(data[key]) } : {})),
      set: vi.fn(async (items) => {
        Object.assign(data, structuredClone(items));
        onChanged.emit();
      }),
    },
  };
}

export function createFakeChrome() {
  return {
    storage: createFakeStorage(),
    action: { setBadgeText: vi.fn(), setBadgeBackgroundColor: vi.fn() },
    alarms: { get: vi.fn(async () => undefined), create: vi.fn(), onAlarm: createFakeEvent() },
    notifications: { create: vi.fn(), clear: vi.fn(), onClicked: createFakeEvent() },
    runtime: {
      getURL: (path) => `chrome-extension://id/${path}`,
      sendMessage: vi.fn(async () => ({ ok: true })),
      onInstalled: createFakeEvent(),
      onStartup: createFakeEvent(),
      onMessage: createFakeEvent(),
    },
    scripting: { executeScript: vi.fn() },
    tabs: { query: vi.fn(async () => []), create: vi.fn() },
  };
}
