import { describe, expect, it, vi } from 'vitest';
import { notifyPriceDrop, openProductFromNotification } from '../../src/background/notifier.js';
import { ASIN, buildProduct } from '../helpers/fixtures.js';

const createdIds = () => chrome.notifications.create.mock.calls.map(([id]) => id);

describe('notifyPriceDrop', () => {
  it('informa o produto, o percentual e os preços', () => {
    notifyPriceDrop(buildProduct(), { from: 100, to: 75 });
    expect(chrome.notifications.create).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        type: 'basic',
        iconUrl: 'chrome-extension://id/icons/icon128.png',
        title: 'Preço caiu 25%!',
        message: 'Fone\nDe R$\u00a0100,00 por R$\u00a075,00',
      }),
    );
  });

  it('usa ids diferentes para quedas sucessivas do mesmo produto', () => {
    vi.useFakeTimers();
    notifyPriceDrop(buildProduct(), { from: 100, to: 90 });
    vi.advanceTimersByTime(1000);
    notifyPriceDrop(buildProduct(), { from: 90, to: 80 });
    expect(new Set(createdIds()).size).toBe(2);
  });
});

describe('openProductFromNotification', () => {
  it('abre a página do produto e fecha a notificação', () => {
    notifyPriceDrop(buildProduct(), { from: 100, to: 90 });
    const [id] = createdIds();
    openProductFromNotification(id);
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: `https://www.amazon.com.br/dp/${ASIN}` });
    expect(chrome.notifications.clear).toHaveBeenCalledWith(id);
  });

  it('ignora notificações de outro tipo', () => {
    openProductFromNotification('outra:coisa');
    expect(chrome.tabs.create).not.toHaveBeenCalled();
  });
});
