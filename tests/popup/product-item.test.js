// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createProductItem } from '../../src/popup/product-item.js';
import { getProducts, saveProduct } from '../../src/shared/storage.js';
import { ASIN, buildProduct } from '../helpers/fixtures.js';

const render = (overrides) => createProductItem(buildProduct(overrides));
const textOf = (item, selector) => item.querySelector(selector)?.textContent.replaceAll('\u00a0', ' ');

describe('createProductItem', () => {
  it('mostra título com link, imagem e preço', () => {
    const item = render();
    expect(item.querySelector('a.title').href).toBe(`https://www.amazon.com.br/dp/${ASIN}`);
    expect(textOf(item, 'a.title')).toBe('Fone');
    expect(item.querySelector('img').src).toBe('https://img.example/fone.jpg');
    expect(textOf(item, '.price')).toBe('R$ 100,00');
  });

  it('não destaca um produto sem variação', () => {
    const item = render();
    expect(item.classList.contains('has-drop')).toBe(false);
    expect(item.querySelector('.old-price, .change')).toBeNull();
    expect(textOf(item, '.meta')).toBe('Cadastrado por R$ 100,00');
  });

  it('destaca a queda em relação ao cadastro', () => {
    const item = render({ lastPrice: 75, lowestPrice: 70 });
    expect(item.classList.contains('has-drop')).toBe(true);
    expect(textOf(item, '.old-price')).toBe('R$ 100,00');
    expect(textOf(item, '.change.down')).toBe('↓ 25%');
    expect(textOf(item, '.meta')).toBe('Cadastrado por R$ 100,00 · mínimo R$ 70,00');
  });

  it('mostra o aumento sem destacar', () => {
    const item = render({ lastPrice: 110 });
    expect(textOf(item, '.change.up')).toBe('↑ 10%');
    expect(item.querySelector('.old-price')).toBeNull();
    expect(item.classList.contains('has-drop')).toBe(false);
  });

  it('usa valores substitutos sem imagem e sem preço', () => {
    const item = render({ image: '', lastPrice: null });
    expect(item.querySelector('img').src).toBe('chrome-extension://id/icons/icon48.png');
    expect(textOf(item, '.price')).toBe('—');
  });

  it('trata o título como texto, não como HTML', () => {
    const item = render({ title: '<b id="injetado">x</b>' });
    expect(item.querySelector('#injetado')).toBeNull();
  });

  it.each([
    ['unavailable', 'Sem preço no momento'],
    ['blocked', 'A Amazon pediu verificação'],
    ['error', 'Falha ao consultar a página'],
  ])('avisa sobre o status "%s"', (status, warning) => {
    expect(render({ status }).textContent).toContain(warning);
  });

  it('oferece os intervalos e grava o escolhido', async () => {
    await saveProduct(buildProduct({ interval: 30 }));
    const select = render({ interval: 30 }).querySelector('select');
    expect([...select.options].map((option) => option.textContent)).toEqual(['15 min', '30 min', '45 min', '1 h']);
    expect(select.value).toBe('30');

    select.value = '15';
    select.dispatchEvent(new Event('change'));
    await vi.waitFor(async () => expect((await getProducts())[ASIN].interval).toBe(15));
  });

  it('para de monitorar ao clicar em remover', async () => {
    await saveProduct(buildProduct());
    render().querySelector('.remove').click();
    await vi.waitFor(async () => expect(await getProducts()).toEqual({}));
  });
});
