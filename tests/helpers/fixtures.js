import { createProduct } from '../../src/shared/product.js';

export const ASIN = 'B0ABCDE123';
export const OTHER_ASIN = 'B0ZZZZZ999';

/** Produto cadastrado por R$ 100,00; `overrides` substitui qualquer campo. */
export function buildProduct(overrides = {}) {
  const product = createProduct({ asin: ASIN, title: 'Fone', image: 'https://img.example/fone.jpg', price: 100 });
  return { ...product, ...overrides };
}

/** Página de produto mínima; `price` no formato brasileiro ("1.234,56") ou null para não exibir preço. */
export function productPageHtml(price) {
  const priceBlock = price ? `<div class="priceToPay"><span class="a-offscreen">R$ ${price}</span></div>` : '';
  return `<div id="dp"><span id="productTitle">Fone</span>${priceBlock}</div>`;
}
