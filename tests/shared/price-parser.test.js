import { describe, expect, it } from 'vitest';
import { extractPrice, isBlockedPage, isProductPage } from '../../src/shared/price-parser.js';

const fullPrice = (price) => `<span class="a-offscreen">R$${price}</span>`;
const splitPrice = (whole, fraction) =>
  `<span class="a-price-whole">${whole}<span class="a-price-decimal">,</span></span>` +
  `<span class="a-price-fraction">${fraction}</span>`;

describe('extractPrice', () => {
  it.each([
    ['inteiro', fullPrice('89,90'), 89.9],
    ['inteiro com milhar', fullPrice('1.234.567,89'), 1234567.89],
    ['inteiro com &nbsp;', fullPrice('&nbsp;1.234,56'), 1234.56],
    ['inteiro com espaço não separável', fullPrice('\u00a01.234,56'), 1234.56],
    ['separado em reais e centavos', splitPrice('1.234', '56'), 1234.56],
  ])('lê o preço no formato %s', (_case, price, expected) => {
    expect(extractPrice(`<span class="a-price priceToPay">${price}</span>`)).toBe(expected);
  });

  it('usa o primeiro preço do trecho, qualquer que seja o formato', () => {
    const region = (content) => `<div id="corePrice_desktop">${content}</div>`;
    expect(extractPrice(region(fullPrice('10,00') + splitPrice('20', '00')))).toBe(10);
    expect(extractPrice(region(splitPrice('20', '00') + fullPrice('10,00')))).toBe(20);
  });

  it('prefere o preço marcado como "a pagar" ao preço riscado que aparece antes', () => {
    const html = `<div id="corePrice_desktop">${fullPrice('200,00')}</div><b class="priceToPay">${fullPrice('150,00')}</b>`;
    expect(extractPrice(html)).toBe(150);
  });

  it('respeita a ordem de preferência dos blocos, não a ordem na página', () => {
    const html = `<div id="buybox">${fullPrice('50,00')}</div><div id="corePrice_desktop">${fullPrice('40,00')}</div>`;
    expect(extractPrice(html)).toBe(40);
  });

  it('passa ao bloco seguinte quando o preferido está sem preço', () => {
    const html = `<div id="buybox">${fullPrice('50,00')}</div><div id="apex_desktop"></div>`;
    expect(extractPrice(html)).toBe(50);
  });

  it('ignora preços fora dos blocos conhecidos, como os de produtos relacionados', () => {
    expect(extractPrice(`<div id="relacionados">${fullPrice('9,90')}</div>`)).toBeNull();
  });

  it('recorre aos dados embutidos na página', () => {
    expect(extractPrice('<input id="twister-plus-price-data-price" type="hidden" value="79.9">')).toBe(79.9);
    expect(extractPrice('<script>{"priceAmount": 59.90}</script>')).toBe(59.9);
  });

  it('descarta valores inválidos', () => {
    expect(extractPrice('<script>{"priceAmount":0}</script>')).toBeNull();
    expect(extractPrice('<script>{"priceAmount":1.2.3}</script>')).toBeNull();
    expect(extractPrice(`<b class="priceToPay">${fullPrice('0,00')}</b>`)).toBeNull();
  });

  it('retorna null quando a página não exibe preço', () => {
    expect(extractPrice('<div id="dp">Não disponível</div>')).toBeNull();
  });
});

describe('isBlockedPage', () => {
  it('reconhece a verificação anti-robô', () => {
    expect(isBlockedPage('<form action="/errors/validateCaptcha"></form>')).toBe(true);
  });

  it('não confunde uma página de produto que cita o captcha', () => {
    expect(isBlockedPage('<span id="productTitle">Fone</span><script>opfcaptcha</script>')).toBe(false);
  });

  it('não considera bloqueada uma página qualquer', () => {
    expect(isBlockedPage('<h1>Erro</h1>')).toBe(false);
  });
});

describe('isProductPage', () => {
  it.each([
    ['<span id="productTitle">', true],
    ['<div id="dp">', true],
    ['<h1>Página não encontrada</h1>', false],
  ])('%s -> %s', (html, expected) => {
    expect(isProductPage(html)).toBe(expected);
  });
});
