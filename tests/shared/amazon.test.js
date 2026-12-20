import { describe, expect, it } from 'vitest';
import { asinFromUrl, productUrl } from '../../src/shared/amazon.js';

describe('asinFromUrl', () => {
  it.each([
    'https://www.amazon.com.br/dp/B0ABCDE123',
    'https://www.amazon.com.br/Fone-Bluetooth/dp/B0ABCDE123/ref=sr_1_1?th=1',
    'https://www.amazon.com.br/dp/B0ABCDE123?psc=1',
    'https://www.amazon.com.br/gp/product/B0ABCDE123',
    'https://www.amazon.com.br/gp/aw/d/B0ABCDE123',
    'https://www.amazon.com.br/dp/b0abcde123',
  ])('extrai o ASIN de %s', (url) => {
    expect(asinFromUrl(url)).toBe('B0ABCDE123');
  });

  it.each([
    ['outro domínio da Amazon', 'https://www.amazon.com/dp/B0ABCDE123'],
    ['domínio que apenas contém o da Amazon', 'https://www.amazon.com.br.example.com/dp/B0ABCDE123'],
    ['página que não é de produto', 'https://www.amazon.com.br/s?k=fone'],
    ['código com tamanho errado', 'https://www.amazon.com.br/dp/B0ABCDE1234'],
    ['texto que não é URL', 'não é uma url'],
  ])('retorna null para %s', (_case, url) => {
    expect(asinFromUrl(url)).toBeNull();
  });
});

describe('productUrl', () => {
  it('monta um endereço do qual o mesmo ASIN pode ser extraído', () => {
    expect(productUrl('B0ABCDE123')).toBe('https://www.amazon.com.br/dp/B0ABCDE123');
    expect(asinFromUrl(productUrl('B0ABCDE123'))).toBe('B0ABCDE123');
  });
});
