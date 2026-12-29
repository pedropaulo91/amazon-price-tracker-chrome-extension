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
    expect(byId('search-bar').hidden).toBe(true);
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

describe('pesquisa', () => {
  function search(text) {
    byId('search').value = text;
    byId('search').dispatchEvent(new Event('input'));
  }

  beforeEach(async () => {
    await saveProduct(buildProduct({ asin: 'A', title: 'Fone Bluetooth', addedAt: 1 }));
    await saveProduct(buildProduct({ asin: 'B', title: 'Teclado Mecânico', addedAt: 2 }));
    await saveProduct(buildProduct({ asin: 'C', title: 'Mouse sem fio', addedAt: 3, lastPrice: 90 }));
  });

  it('filtra as colunas e mantém visível a coluna sem resultados', async () => {
    await openPopup();
    expect(byId('search-bar').hidden).toBe(false);

    search('mecanico');
    expect(titlesIn('other-list')).toEqual(['Teclado Mecânico']);
    expect(titlesIn('drop-list')).toEqual([]);
    expect(byId('drop-column').hidden).toBe(false);
    expect(byId('drop-no-results').hidden).toBe(false);
    expect(byId('other-no-results').hidden).toBe(true);
    expect(byId('drop-count').textContent).toBe('0');
    expect(byId('other-count').textContent).toBe('1');
  });

  it('restaura a lista ao limpar o campo', async () => {
    await openPopup();
    search('fone');
    search('');
    expect(titlesIn('other-list')).toEqual(['Teclado Mecânico', 'Fone Bluetooth']);
    expect(titlesIn('drop-list')).toEqual(['Mouse sem fio']);
    expect(byId('drop-no-results').hidden).toBe(true);
  });

  it('mantém a altura das colunas enquanto há texto e a libera ao limpar o campo', async () => {
    await openPopup();
    const columns = byId('columns');
    // O jsdom não calcula layout: simula a altura que a área das colunas tinha antes da pesquisa.
    Object.defineProperty(columns, 'offsetHeight', { configurable: true, get: () => 320 });

    search('fone');
    expect(columns.style.minHeight).toBe('320px');

    Object.defineProperty(columns, 'offsetHeight', { configurable: true, get: () => 90 });
    search('fone bluetooth');
    expect(columns.style.minHeight).toBe('320px');

    search('  ');
    expect(columns.style.minHeight).toBe('');
  });

  it('continua aplicada quando o armazenamento muda', async () => {
    await openPopup();
    search('fio');
    await saveProduct(buildProduct({ asin: 'D', title: 'Carregador sem fio', addedAt: 4 }));
    await saveProduct(buildProduct({ asin: 'E', title: 'Monitor', addedAt: 5 }));
    await vi.waitFor(() => expect(byId('summary').textContent).toBe('5 produto(s) monitorado(s)'));
    expect(titlesIn('other-list')).toEqual(['Carregador sem fio']);
    expect(titlesIn('drop-list')).toEqual(['Mouse sem fio']);
  });
});

describe('remover produto', () => {
  beforeEach(() => saveProduct(buildProduct()));

  it('só para de monitorar depois da confirmação', async () => {
    await openPopup();
    byId('other-list').querySelector('.remove').click();
    expect(byId('remove-dialog').open).toBe(true);

    byId('remove-dialog').querySelector('button[value="cancel"]').click();
    await vi.waitFor(() => expect(byId('remove-dialog').open).toBe(false));
    expect(await getProducts()).toHaveProperty(ASIN);

    byId('other-list').querySelector('.remove').click();
    byId('remove-dialog').querySelector('button[value="confirm"]').click();
    await vi.waitFor(() => expect(titlesIn('other-list')).toEqual([]));
    expect(await getProducts()).toEqual({});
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
