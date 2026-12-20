import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkPrices } from '../../src/background/price-checker.js';
import { getProducts, isChecking, removeProduct, saveProduct } from '../../src/shared/storage.js';
import { ASIN, buildProduct, OTHER_ASIN, productPageHtml } from '../helpers/fixtures.js';

const HOUR = 60 * 60_000;

const respondWith = (html, { ok = true, status = 200 } = {}) =>
  fetch.mockImplementation(async () => ({ ok, status, text: async () => html }));

/** Executa a verificação até o fim, sem esperar de verdade entre os produtos. */
async function runCheck(options) {
  const check = checkPrices(options);
  await vi.runAllTimersAsync();
  await check;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', vi.fn());
  respondWith(productPageHtml('100,00'));
});

describe('checkPrices', () => {
  it('registra a queda e notifica', async () => {
    await saveProduct(buildProduct());
    respondWith(productPageHtml('80,00'));
    await runCheck();

    expect((await getProducts())[ASIN]).toMatchObject({ status: 'ok', lastPrice: 80, lowestPrice: 80 });
    expect(chrome.notifications.create).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith(
      `https://www.amazon.com.br/dp/${ASIN}?th=1&psc=1`,
      expect.objectContaining({ cache: 'no-store' }),
    );
  });

  it('não notifica quando o preço não cai', async () => {
    await saveProduct(buildProduct());
    await runCheck();
    expect(chrome.notifications.create).not.toHaveBeenCalled();
  });

  it.each([
    ['unavailable', 'produto sem preço', () => respondWith(productPageHtml(null))],
    ['blocked', 'captcha', () => respondWith('<form action="/errors/validateCaptcha">')],
    ['error', 'página que não é de produto', () => respondWith('<h1>Olá</h1>')],
    ['error', 'resposta HTTP de erro', () => respondWith(productPageHtml('1,00'), { ok: false, status: 503 })],
    ['error', 'falha de rede', () => fetch.mockRejectedValue(new TypeError('Failed to fetch'))],
  ])('grava o status "%s" e preserva o preço: %s', async (status, _case, arrange) => {
    await saveProduct(buildProduct());
    arrange();
    await runCheck();
    expect((await getProducts())[ASIN]).toMatchObject({ status, lastPrice: 100 });
    expect(chrome.notifications.create).not.toHaveBeenCalled();
  });

  it('consulta só os produtos vencidos com onlyDue e todos sem ele', async () => {
    await saveProduct(buildProduct({ lastChecked: Date.now() - HOUR }));
    await saveProduct(buildProduct({ asin: OTHER_ASIN }));

    await runCheck({ onlyDue: true });
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][0]).toContain(ASIN);

    fetch.mockClear();
    await runCheck();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('espera 3 s entre um produto e outro', async () => {
    await saveProduct(buildProduct());
    await saveProduct(buildProduct({ asin: OTHER_ASIN }));
    const check = checkPrices();

    await vi.advanceTimersByTimeAsync(2999);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    await check;
  });

  it('aproveita a verificação em andamento e permite outra depois', async () => {
    await saveProduct(buildProduct());
    const first = checkPrices();
    expect(checkPrices()).toBe(first);
    await first;
    expect(fetch).toHaveBeenCalledOnce();

    await checkPrices();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('sinaliza a verificação enquanto ela dura', async () => {
    await saveProduct(buildProduct());
    let checkingDuringFetch;
    fetch.mockImplementation(async () => {
      checkingDuringFetch = await isChecking();
      throw new Error('falha');
    });
    await runCheck();
    expect(checkingDuringFetch).toBe(true);
    expect(await isChecking()).toBe(false);
  });

  it('desfaz a sinalização mesmo se a gravação do produto falhar', async () => {
    await saveProduct(buildProduct());
    const set = chrome.storage.local.set.getMockImplementation();
    chrome.storage.local.set.mockImplementation((items) =>
      'products' in items ? Promise.reject(new Error('cota excedida')) : set(items),
    );
    await expect(checkPrices()).rejects.toThrow('cota excedida');
    expect(await isChecking()).toBe(false);
  });

  it('não recadastra nem notifica um produto removido durante a consulta', async () => {
    await saveProduct(buildProduct());
    fetch.mockImplementation(async () => {
      await removeProduct(ASIN);
      return { ok: true, text: async () => productPageHtml('50,00') };
    });
    await runCheck();
    expect(await getProducts()).toEqual({});
    expect(chrome.notifications.create).not.toHaveBeenCalled();
  });

  it('não faz nada sem produtos', async () => {
    await runCheck();
    expect(fetch).not.toHaveBeenCalled();
    expect(chrome.storage.local.set).not.toHaveBeenCalled();
  });
});
