// Regras de negócio de um produto monitorado. Funções puras, sem acesso às APIs do navegador.

import { ALARM_PERIOD_MINUTES, DEFAULT_CHECK_INTERVAL_MINUTES, ProductStatus } from './constants.js';

const MS_PER_MINUTE = 60_000;
const MAX_HISTORY_ENTRIES = 100;
const PRICE_TOLERANCE = 0.005; // diferenças menores que meio centavo são ruído de ponto flutuante

// Variações menores que R$ 1,00 (ex.: centavos) são registradas, mas não geram notificação,
// seta de variação nem destaque. A tolerância absorve o erro de ponto flutuante (100 - 99 = 0,9999…).
const MIN_SIGNIFICANT_CHANGE_BRL = 1;
const SIGNIFICANT_CHANGE_BRL = MIN_SIGNIFICANT_CHANGE_BRL - PRICE_TOLERANCE;

// O horário da última verificação é gravado um pouco depois do disparo do alarme;
// meio período de folga evita que o produto "perca" o disparo seguinte.
const DUE_TOLERANCE_MINUTES = ALARM_PERIOD_MINUTES / 2;

export function createProduct({ asin, title, image, price }, now = Date.now()) {
  return {
    asin,
    title,
    image,
    initialPrice: price,
    lastPrice: price,
    lowestPrice: price,
    addedAt: now,
    lastChecked: now,
    interval: DEFAULT_CHECK_INTERVAL_MINUTES,
    status: ProductStatus.OK,
    history: [{ t: now, price }],
  };
}

export function checkIntervalOf(product) {
  return product.interval || DEFAULT_CHECK_INTERVAL_MINUTES;
}

export function isDueForCheck(product, now = Date.now()) {
  const elapsedMinutes = (now - (product.lastChecked || 0)) / MS_PER_MINUTE;
  return elapsedMinutes >= checkIntervalOf(product) - DUE_TOLERANCE_MINUTES;
}

/**
 * Registra no produto o resultado de uma consulta ({ status, price? }).
 * Retorna { from, to } se o preço caiu desde a consulta anterior (dispara a notificação), ou null.
 */
export function recordCheckResult(product, result, now = Date.now()) {
  product.status = result.status;
  product.lastChecked = now;
  removeLegacyFields(product);

  if (result.status !== ProductStatus.OK) return null;
  return recordPrice(product, result.price, now);
}

/** Variação do preço atual em relação ao do cadastro (ex.: -0.1 = caiu 10%), ou null se menor que R$ 1,00. */
export function changeSinceAdded(product) {
  if (product.lastPrice == null || product.initialPrice == null) return null;
  if (Math.abs(product.lastPrice - product.initialPrice) < SIGNIFICANT_CHANGE_BRL) return null;

  return product.lastPrice / product.initialPrice - 1;
}

/** O preço atual está pelo menos R$ 1,00 abaixo do preço do cadastro? */
export function hasPriceDrop(product) {
  if (product.lastPrice == null || product.initialPrice == null) return false;
  return isSignificantlyBelow(product.lastPrice, product.initialPrice);
}

/** Desconto em relação ao preço do cadastro (ex.: 0.1 = 10%), ou 0 se o produto não estiver em queda. */
export function discountSinceAdded(product) {
  return hasPriceDrop(product) ? 1 - product.lastPrice / product.initialPrice : 0;
}

/** O título contém todos os termos da pesquisa, sem diferenciar maiúsculas nem acentos? Pesquisa vazia aceita tudo. */
export function matchesSearch(product, query) {
  const title = normalizeForSearch(product.title ?? '');
  return normalizeForSearch(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => title.includes(term));
}

function normalizeForSearch(text) {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('pt-BR');
}

function recordPrice(product, price, now) {
  const previousPrice = product.lastPrice;
  product.lastPrice = price;
  product.lowestPrice = Math.min(product.lowestPrice ?? price, price);

  const isFirstPrice = previousPrice == null;
  if (isFirstPrice || Math.abs(price - previousPrice) >= PRICE_TOLERANCE) {
    appendToHistory(product, price, now);
  }

  const dropped = !isFirstPrice && isSignificantlyBelow(price, previousPrice);
  return dropped ? { from: previousPrice, to: price } : null;
}

/** Campos gravados por versões anteriores, quando o destaque não era calculado só a partir dos preços. */
function removeLegacyFields(product) {
  delete product.priceDrop;
  delete product.dismissedAtPrice;
}

function isSignificantlyBelow(price, reference) {
  return reference - price >= SIGNIFICANT_CHANGE_BRL;
}

function appendToHistory(product, price, now) {
  product.history = [...(product.history || []), { t: now, price }].slice(-MAX_HISTORY_ENTRIES);
}
