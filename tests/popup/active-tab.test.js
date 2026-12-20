// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { findActiveProductTab, readProductFromTab } from '../../src/popup/active-tab.js';
import { ASIN, productPageHtml } from '../helpers/fixtures.js';

describe('findActiveProductTab', () => {
  it('identifica o produto da aba ativa', async () => {
    chrome.tabs.query.mockResolvedValue([{ id: 7, url: `https://www.amazon.com.br/dp/${ASIN}` }]);
    expect(await findActiveProductTab()).toEqual({ tabId: 7, asin: ASIN });
    expect(chrome.tabs.query).toHaveBeenCalledWith({ active: true, currentWindow: true });
  });

  it.each([
    ['a aba é de outro site', [{ id: 7, url: 'https://example.com/' }]],
    ['o endereço da aba não está acessível', [{ id: 7 }]],
    ['não há aba ativa', []],
  ])('retorna null quando %s', async (_case, tabs) => {
    chrome.tabs.query.mockResolvedValue(tabs);
    expect(await findActiveProductTab()).toBeNull();
  });
});

describe('readProductFromTab', () => {
  // O documento do jsdom faz o papel da página da Amazon.
  beforeEach(() => {
    document.title = 'Título da aba';
    chrome.scripting.executeScript.mockImplementation(async ({ func }) => [{ result: func() }]);
  });

  it('lê título, imagem e preço da página', async () => {
    document.body.innerHTML = `${productPageHtml('1.234,56')}<img id="landingImage" src="https://img.example/a.jpg">`;
    expect(await readProductFromTab(7)).toEqual({
      title: 'Fone',
      image: 'https://img.example/a.jpg',
      price: 1234.56,
    });
    expect(chrome.scripting.executeScript.mock.calls[0][0].target).toEqual({ tabId: 7 });
  });

  it('usa o título da aba e deixa imagem e preço vazios quando a página não os tem', async () => {
    document.body.innerHTML = '';
    expect(await readProductFromTab(7)).toEqual({ title: 'Título da aba', image: '', price: null });
  });

  it('descarta imagens que não são https', async () => {
    document.body.innerHTML = '<img id="landingImage" src="data:image/gif;base64,R0lGOD">';
    expect((await readProductFromTab(7)).image).toBe('');
  });

  it('injeta uma função autossuficiente', async () => {
    document.body.innerHTML = productPageHtml('10,00');
    // O Chrome envia à página só o código-fonte da função: recriá-la a partir do texto revela referências ao módulo.
    chrome.scripting.executeScript.mockImplementation(async ({ func }) => [
      { result: new Function(`return (${func})()`)() },
    ]);
    expect(await readProductFromTab(7)).toMatchObject({ title: 'Fone', price: 10 });
  });
});
