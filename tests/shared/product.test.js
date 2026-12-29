import { describe, expect, it } from 'vitest';
import { ProductStatus } from '../../src/shared/constants.js';
import {
  changeSinceAdded,
  checkIntervalOf,
  createProduct,
  discountSinceAdded,
  hasPriceDrop,
  isDueForCheck,
  matchesSearch,
  recordCheckResult,
} from '../../src/shared/product.js';
import { ASIN, buildProduct } from '../helpers/fixtures.js';

const NOW = Date.UTC(2026, 0, 10);
const MINUTE = 60_000;
const ok = (price) => ({ status: ProductStatus.OK, price });

describe('createProduct', () => {
  it('parte do preço do cadastro em todos os campos de preço', () => {
    expect(createProduct({ asin: ASIN, title: 'Fone', image: '', price: 100 }, NOW)).toEqual({
      asin: ASIN,
      title: 'Fone',
      image: '',
      initialPrice: 100,
      lastPrice: 100,
      lowestPrice: 100,
      addedAt: NOW,
      lastChecked: NOW,
      interval: 60,
      status: 'ok',
      history: [{ t: NOW, price: 100 }],
    });
  });
});

describe('checkIntervalOf', () => {
  it('usa o intervalo do produto ou, sem ele, o padrão', () => {
    expect(checkIntervalOf({ interval: 15 })).toBe(15);
    expect(checkIntervalOf({})).toBe(60);
  });
});

describe('isDueForCheck', () => {
  it.each([
    [15, 7, false],
    [15, 14, true],
    [60, 45, false],
    [60, 59, true],
  ])('intervalo de %s min, verificado há %s min -> %s', (interval, elapsed, expected) => {
    const product = buildProduct({ interval, lastChecked: NOW - elapsed * MINUTE });
    expect(isDueForCheck(product, NOW)).toBe(expected);
  });

  it('considera vencido um produto nunca verificado', () => {
    expect(isDueForCheck(buildProduct({ lastChecked: undefined }), NOW)).toBe(true);
  });
});

describe('recordCheckResult', () => {
  it('retorna a queda e atualiza preço, mínimo, histórico e horário', () => {
    const product = buildProduct({ history: [{ t: 1, price: 100 }] });

    expect(recordCheckResult(product, ok(90), NOW)).toEqual({ from: 100, to: 90 });
    expect(product).toMatchObject({ initialPrice: 100, lastPrice: 90, lowestPrice: 90, lastChecked: NOW });
    expect(product.history).toEqual([
      { t: 1, price: 100 },
      { t: NOW, price: 90 },
    ]);
  });

  it.each([
    ['avisa em queda de exatamente R$ 1,00', 100, 99, true],
    ['avisa em queda de R$ 1,00 com erro de ponto flutuante', 4.35, 3.35, true],
    ['não avisa em queda de R$ 0,99', 100, 99.01, false],
    ['não avisa com preço igual', 100, 100, false],
    ['não avisa em aumento', 100, 120, false],
  ])('%s', (_case, from, to, dropped) => {
    const product = buildProduct({ lastPrice: from });
    expect(recordCheckResult(product, ok(to), NOW)).toEqual(dropped ? { from, to } : null);
    expect(product.lastPrice).toBe(to);
  });

  it('compara com a verificação anterior, não com o cadastro', () => {
    const product = buildProduct({ initialPrice: 100, lastPrice: 80 });
    expect(recordCheckResult(product, ok(85), NOW)).toBeNull();
    expect(recordCheckResult(product, ok(83), NOW)).toEqual({ from: 85, to: 83 });
  });

  it('mantém o menor preço quando o preço sobe', () => {
    const product = buildProduct({ lastPrice: 80, lowestPrice: 80 });
    recordCheckResult(product, ok(95), NOW);
    expect(product.lowestPrice).toBe(80);
  });

  it('não repete no histórico um preço que não mudou', () => {
    const product = buildProduct();
    recordCheckResult(product, ok(100), NOW);
    expect(product.history).toHaveLength(1);
  });

  it('limita o histórico às 100 entradas mais recentes', () => {
    const product = buildProduct({ history: Array.from({ length: 100 }, (_, t) => ({ t, price: 100 })) });
    recordCheckResult(product, ok(90), NOW);
    expect(product.history).toHaveLength(100);
    expect(product.history[0].t).toBe(1);
    expect(product.history.at(-1)).toEqual({ t: NOW, price: 90 });
  });

  it('registra o primeiro preço de um produto sem preço nem histórico, sem acusar queda', () => {
    const product = buildProduct({ lastPrice: null, lowestPrice: null, history: undefined });
    expect(recordCheckResult(product, ok(90), NOW)).toBeNull();
    expect(product).toMatchObject({ lastPrice: 90, lowestPrice: 90, history: [{ t: NOW, price: 90 }] });
  });

  it.each([ProductStatus.UNAVAILABLE, ProductStatus.BLOCKED, ProductStatus.ERROR])(
    'com status "%s", preserva os preços e registra o horário',
    (status) => {
      const product = buildProduct();
      expect(recordCheckResult(product, { status }, NOW)).toBeNull();
      expect(product).toMatchObject({ status, lastPrice: 100, lowestPrice: 100, lastChecked: NOW });
      expect(product.history).toHaveLength(1);
    },
  );

  it('remove os campos gravados por versões anteriores', () => {
    const product = buildProduct({ priceDrop: { from: 100, to: 90 }, dismissedAtPrice: 90 });
    recordCheckResult(product, ok(100), NOW);
    expect(product).not.toHaveProperty('priceDrop');
    expect(product).not.toHaveProperty('dismissedAtPrice');
  });
});

describe('variação em relação ao cadastro', () => {
  it.each([
    { name: 'queda', lastPrice: 90, change: -0.1, dropped: true, discount: 0.1 },
    { name: 'queda de exatamente R$ 1,00', lastPrice: 99, change: -0.01, dropped: true, discount: 0.01 },
    { name: 'aumento', lastPrice: 110, change: 0.1, dropped: false, discount: 0 },
  ])('$name', ({ lastPrice, change, dropped, discount }) => {
    const product = buildProduct({ lastPrice });
    expect(changeSinceAdded(product)).toBeCloseTo(change);
    expect(hasPriceDrop(product)).toBe(dropped);
    expect(discountSinceAdded(product)).toBeCloseTo(discount);
  });

  it.each([
    ['queda menor que R$ 1,00', 99.01],
    ['aumento menor que R$ 1,00', 100.99],
    ['produto sem preço atual', null],
  ])('desconsidera %s', (_case, lastPrice) => {
    const product = buildProduct({ lastPrice });
    expect(changeSinceAdded(product)).toBeNull();
    expect(hasPriceDrop(product)).toBe(false);
    expect(discountSinceAdded(product)).toBe(0);
  });
});

describe('matchesSearch', () => {
  const product = buildProduct({ title: 'Fone de Ouvido Bluetooth Sem Fio Áudio' });

  it.each(['', '   '])('aceita qualquer produto quando a pesquisa está vazia (%j)', (query) => {
    expect(matchesSearch(product, query)).toBe(true);
  });

  it('não diferencia maiúsculas', () => {
    expect(matchesSearch(product, 'BLUETOOTH')).toBe(true);
  });

  it('ignora acentos no título e na pesquisa', () => {
    expect(matchesSearch(product, 'audio')).toBe(true);
    expect(matchesSearch(buildProduct({ title: 'Fone' }), 'fône')).toBe(true);
  });

  it('exige todos os termos, em qualquer ordem', () => {
    expect(matchesSearch(product, 'bluetooth  fone')).toBe(true);
    expect(matchesSearch(product, 'fone teclado')).toBe(false);
  });

  it('não encontra nada em produto sem título', () => {
    expect(matchesSearch(buildProduct({ title: undefined }), 'fone')).toBe(false);
    expect(matchesSearch(buildProduct({ title: undefined }), '')).toBe(true);
  });
});
