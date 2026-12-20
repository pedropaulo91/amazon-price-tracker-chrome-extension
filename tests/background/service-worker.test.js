import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveProduct } from '../../src/shared/storage.js';
import { ASIN, buildProduct } from '../helpers/fixtures.js';

const checkPrices = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../../src/background/price-checker.js', () => ({ checkPrices }));

// O módulo registra os eventos ao ser importado, então é reimportado sobre o `chrome` novo de cada teste.
beforeEach(async () => {
  checkPrices.mockClear();
  vi.resetModules();
  await import('../../src/background/service-worker.js');
});

describe('agendamento', () => {
  it.each(['onInstalled', 'onStartup'])('cria o alarme de 15 min em %s', async (event) => {
    await Promise.all(chrome.runtime[event].emit());
    expect(chrome.alarms.create).toHaveBeenCalledExactlyOnceWith(
      'check-prices',
      expect.objectContaining({ periodInMinutes: 15 }),
    );
  });

  it('mantém o alarme que já está com o período certo', async () => {
    chrome.alarms.get.mockResolvedValue({ periodInMinutes: 15 });
    await Promise.all(chrome.runtime.onStartup.emit());
    expect(chrome.alarms.create).not.toHaveBeenCalled();
  });

  it('recria um alarme com período diferente', async () => {
    chrome.alarms.get.mockResolvedValue({ periodInMinutes: 60 });
    await Promise.all(chrome.runtime.onInstalled.emit());
    expect(chrome.alarms.create).toHaveBeenCalledOnce();
  });

  it('verifica só os produtos vencidos quando o alarme dispara', () => {
    chrome.alarms.onAlarm.emit({ name: 'outro-alarme' });
    expect(checkPrices).not.toHaveBeenCalled();
    chrome.alarms.onAlarm.emit({ name: 'check-prices' });
    expect(checkPrices).toHaveBeenCalledExactlyOnceWith({ onlyDue: true });
  });
});

describe('mensagens', () => {
  it('verifica todos os produtos e responde ao terminar', async () => {
    const sendResponse = vi.fn();
    // `true` mantém o canal aberto até a resposta assíncrona.
    expect(chrome.runtime.onMessage.emit({ type: 'checkNow' }, {}, sendResponse)).toEqual([true]);
    expect(checkPrices).toHaveBeenCalledExactlyOnceWith();
    await vi.waitFor(() => expect(sendResponse).toHaveBeenCalledWith({ ok: true }));
  });

  it.each([[{ type: 'outra' }], [undefined]])('ignora a mensagem %o', (message) => {
    expect(chrome.runtime.onMessage.emit(message, {}, vi.fn())).toEqual([false]);
    expect(checkPrices).not.toHaveBeenCalled();
  });
});

describe('contador do ícone', () => {
  it.each(['onInstalled', 'onStartup'])('é refeito em %s', async (event) => {
    await Promise.all(chrome.runtime[event].emit());
    expect(chrome.action.setBadgeText).toHaveBeenCalledWith({ text: '' });
  });

  it('é refeito quando o armazenamento muda', async () => {
    await saveProduct(buildProduct({ lastPrice: 90 }));
    await vi.waitFor(() => expect(chrome.action.setBadgeText).toHaveBeenCalledWith({ text: '1' }));
  });
});

it('abre o produto ao clicar na notificação', () => {
  chrome.notifications.onClicked.emit(`drop:${ASIN}:1`);
  expect(chrome.tabs.create).toHaveBeenCalledOnce();
});
