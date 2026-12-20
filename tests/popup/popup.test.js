// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getProducts, saveProduct, setChecking } from '../../src/shared/storage.js';
import { ASIN, buildProduct, productPageHtml } from '../helpers/fixtures.js';

const POPUP_HTML = readFileSync('src/popup/popup.html', 'utf8');

const byId = (id) => document.getElementById(id);
const titlesIn = (listId) => [...byId(listId).querySelectorAll('.title')].map((link) => link.textContent);

/** Abre o popup do zero e espera a primeira renderização, que mostra o resumo ou a mensagem de lista vazia. */
async function openPopup() {
  vi.resetModules();
  document.documentElement.innerHTML = POPUP_HTML;
  await import('../../src/popup/popup.js');
  await vi.waitFor(() => expect(byId('summary').textContent !== '' || !byId('empty-message').hidden).toBe(true));
}

function showProductInActiveTab(html = productPageHtml('100,00')) {
  chrome.tabs.query.mockResolvedValue([{ id: 7, url: `https://www.amazon.com.br/dp/${ASIN}` }]);
  chrome.scripting.executeScript.mockResolvedValue([{ result: { title: 'Fone', imageUrl: '', html } }]);
}

describe('lista de produtos', () => {
  it('mostra a mensagem de lista vazia', async () => {
    await openPopup();
    expect(byId('empty-message').hidden).toBe(false);
    expect(byId('drop-column').hidden).toBe(true);
    expect(byId('other-column').hidden).toBe(true);
    expect(byId('check-now').disabled).toBe(true);
    expect(byId('current-product').hidden).toBe(true);
  });

  it('separa em colunas: com desconto, pelo maior; sem desconto, pelo cadastro mais recente', async () => {
    await saveProduct(buildProduct({ asin: 'A', title: 'antigo', addedAt: 1 }));
    await saveProduct(buildProduct({ asin: 'B', title: 'queda de 10%', addedAt: 2, lastPrice: 90 }));
    await saveProduct(buildProduct({ asin: 'C', title: 'recente, mais caro', addedAt: 4, lastPrice: 150 }));
    await saveProduct(buildProduct({ asin: 'D', title: 'queda de 30%', addedAt: 3, lastPrice: 70 }));
    await openPopup();
    expect(titlesIn('drop-list')).toEqual(['queda de 30%', 'queda de 10%']);
    expect(titlesIn('other-list')).toEqual(['recente, mais caro', 'antigo']);
    expect(byId('drop-count').textContent).toBe('2');
    expect(byId('other-count').textContent).toBe('2');
    expect(byId('drop-column').hidden).toBe(false);
    expect(byId('other-column').hidden).toBe(false);
    expect(byId('summary').textContent).toBe('4 produto(s) monitorado(s)');
    expect(byId('empty-message').hidden).toBe(true);
  });

  it('move o produto de coluna quando o preço cai e oculta a coluna vazia', async () => {
    await openPopup();
    await saveProduct(buildProduct());
    await vi.waitFor(() => expect(titlesIn('other-list')).toEqual(['Fone']));
    expect(byId('drop-column').hidden).toBe(true);

    await saveProduct(buildProduct({ lastPrice: 90 }));
    await vi.waitFor(() => expect(titlesIn('drop-list')).toEqual(['Fone']));
    expect(byId('other-column').hidden).toBe(true);
  });
});

describe('Monitorar este produto', () => {
  beforeEach(() => showProductInActiveTab());

  it('cadastra o produto da aba e desativa o botão', async () => {
    await openPopup();
    expect(byId('current-product').hidden).toBe(false);
    expect(byId('track').disabled).toBe(false);

    byId('track').click();
    await vi.waitFor(() => expect(byId('track').textContent).toContain('já está sendo monitorado'));
    expect(byId('track').disabled).toBe(true);
    expect((await getProducts())[ASIN]).toMatchObject({ title: 'Fone', initialPrice: 100 });
  });

  it.each([
    ['a página não exibe preço', 'Não encontrei o preço', () => showProductInActiveTab(productPageHtml(null))],
    [
      'a página não pode ser lida',
      'Não foi possível ler esta página',
      () => chrome.scripting.executeScript.mockRejectedValue(new Error('sem acesso')),
    ],
  ])('mostra o erro e permite tentar de novo quando %s', async (_case, message, arrange) => {
    arrange();
    await openPopup();
    byId('track').click();
    await vi.waitFor(() => expect(byId('track-error').hidden).toBe(false));
    expect(byId('track-error').textContent).toContain(message);
    expect(byId('track').disabled).toBe(false);
    expect(await getProducts()).toEqual({});

    showProductInActiveTab();
    byId('track').click();
    await vi.waitFor(async () => expect(await getProducts()).toHaveProperty(ASIN));
    expect(byId('track-error').hidden).toBe(true);
  });
});

describe('Verificar agora', () => {
  beforeEach(() => saveProduct(buildProduct()));

  it('pede a verificação ao service worker e desativa o botão', async () => {
    // O service worker pode ser encerrado antes de responder; a rejeição não pode vazar.
    chrome.runtime.sendMessage.mockRejectedValue(new Error('canal fechado'));
    await openPopup();
    byId('check-now').click();
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({ type: 'checkNow' });
    expect(byId('check-now').disabled).toBe(true);
  });

  it('reflete a verificação em andamento', async () => {
    await setChecking(true);
    await openPopup();
    expect(byId('check-now').textContent).toBe('Verificando…');
    expect(byId('check-now').disabled).toBe(true);

    await setChecking(false);
    await vi.waitFor(() => expect(byId('check-now').textContent).toBe('Verificar agora'));
    expect(byId('check-now').disabled).toBe(false);
  });
});
