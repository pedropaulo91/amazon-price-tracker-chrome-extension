// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { confirmRemoval } from '../../src/popup/confirm-dialog.js';
import { createProductItem } from '../../src/popup/product-item.js';
import { getProducts, saveProduct } from '../../src/shared/storage.js';
import { ASIN, buildProduct } from '../helpers/fixtures.js';

vi.mock('../../src/popup/confirm-dialog.js', () => ({ confirmRemoval: vi.fn() }));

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

  it('mostra a última verificação sem aviso quando o status é "ok"', () => {
    const item = render({ lastChecked: Date.now() - 10 * 60_000 });
    expect(textOf(item, '.last-check')).toBe('· última há 10 min');
    expect(item.querySelector('.status-warning')).toBeNull();
  });

  it.each([
    ['unavailable', 'sem preço', 'Sem preço no momento'],
    ['blocked', 'captcha', 'A Amazon pediu verificação'],
    ['error', 'falha', 'Falha ao consultar a página'],
  ])('avisa sobre o status "%s" na linha da última verificação', (status, label, warning) => {
    const warningElement = render({ status, lastChecked: Date.now() - 10 * 60_000 }).querySelector('.status-warning');
    expect(warningElement.textContent).toBe(`· ⚠ ${label} há 10 min`);
    expect(warningElement.title).toContain(warning);
  });

  it('mantém o texto completo do resumo de preços no title', () => {
    const item = render({ lastPrice: 75, lowestPrice: 70 });
    expect(item.querySelector('.meta').title).toBe(item.querySelector('.meta').textContent);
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

  it('pede confirmação e para de monitorar quando o usuário confirma', async () => {
    confirmRemoval.mockResolvedValue(true);
    await saveProduct(buildProduct());
    render().querySelector('.remove').click();
    expect(confirmRemoval).toHaveBeenCalledWith('Fone');
    await vi.waitFor(async () => expect(await getProducts()).toEqual({}));
  });

  it('mantém o produto quando o usuário cancela a remoção', async () => {
    confirmRemoval.mockResolvedValue(false);
    await saveProduct(buildProduct());
    render().querySelector('.remove').click();
    await vi.waitFor(() => expect(confirmRemoval).toHaveBeenCalled());
    expect(await getProducts()).toHaveProperty(ASIN);
  });
});
