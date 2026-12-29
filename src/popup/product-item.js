// Monta o item da lista (<li>) de um produto monitorado.

import { CHECK_INTERVALS_MINUTES, ProductStatus } from '../shared/constants.js';
import { productUrl } from '../shared/amazon.js';
import { formatBRL, formatInterval, formatPercent, timeAgo } from '../shared/format.js';
import { changeSinceAdded, checkIntervalOf, hasPriceDrop } from '../shared/product.js';
import { removeProduct, updateProduct } from '../shared/storage.js';
import { confirmRemoval } from './confirm-dialog.js';

const FALLBACK_IMAGE = chrome.runtime.getURL('icons/icon48.png');

const STATUS_WARNING = {
  [ProductStatus.UNAVAILABLE]: 'Sem preço no momento (indisponível?)',
  [ProductStatus.BLOCKED]: 'A Amazon pediu verificação; nova tentativa na próxima rodada',
  [ProductStatus.ERROR]: 'Falha ao consultar a página',
};

/** Versão curta do aviso, que cabe na linha da última verificação sem aumentar o cartão. */
const STATUS_LABEL = {
  [ProductStatus.UNAVAILABLE]: 'sem preço',
  [ProductStatus.BLOCKED]: 'captcha',
  [ProductStatus.ERROR]: 'falha',
};

export function createProductItem(product) {
  const details = element('div', {}, [
    createTitleLink(product),
    createPriceLine(product),
    createPriceSummary(product),
    createIntervalPicker(product),
  ]);

  const className = hasPriceDrop(product) ? 'has-drop' : '';
  return element('li', { className }, [createThumbnail(product), details, createRemoveButton(product)]);
}

function createThumbnail(product) {
  return element('img', { src: product.image || FALLBACK_IMAGE, alt: '' });
}

function createTitleLink(product) {
  return element('a', {
    className: 'title',
    href: productUrl(product.asin),
    target: '_blank',
    textContent: product.title,
    title: product.title,
  });
}

function createPriceLine(product) {
  const currentPrice = product.lastPrice != null ? formatBRL(product.lastPrice) : '—';
  return element('div', { className: 'price' }, [currentPrice, createOldPrice(product), createChangeBadge(product)]);
}

/** Preço do cadastro riscado, só em caso de queda: riscar um preço menor que o atual sugeriria um desconto. */
function createOldPrice(product) {
  if (!hasPriceDrop(product)) return null;
  return element('s', {
    className: 'old-price',
    textContent: formatBRL(product.initialPrice),
    title: 'Preço ao cadastrar',
  });
}

function createChangeBadge(product) {
  const change = changeSinceAdded(product);
  if (change === null) return null;

  const fell = change < 0;
  return element('span', {
    className: `change ${fell ? 'down' : 'up'}`,
    textContent: `${fell ? '↓' : '↑'} ${formatPercent(Math.abs(change))}`,
    title: `Preço ao cadastrar: ${formatBRL(product.initialPrice)}`,
  });
}

function createPriceSummary(product) {
  const parts = [`Cadastrado por ${formatBRL(product.initialPrice)}`];
  if (product.lowestPrice < product.initialPrice) {
    parts.push(`mínimo ${formatBRL(product.lowestPrice)}`);
  }
  const text = parts.join(' · ');
  return element('div', { className: 'meta single-line', textContent: text, title: text });
}

function createIntervalPicker(product) {
  const options = CHECK_INTERVALS_MINUTES.map((minutes) =>
    element('option', { value: String(minutes), textContent: formatInterval(minutes) }),
  );
  const select = element('select', { title: 'Intervalo de verificação deste produto' }, options);
  select.value = String(checkIntervalOf(product));

  select.addEventListener('change', () => {
    const interval = Number(select.value);
    updateProduct(product.asin, (current) => {
      current.interval = interval;
    });
  });

  return element('label', { className: 'meta interval' }, ['A cada', select, createLastCheck(product)]);
}

/** Momento da última verificação; se ela falhou, vira um aviso curto, com a explicação completa no title. */
function createLastCheck(product) {
  const elapsed = timeAgo(product.lastChecked);
  const warning = STATUS_WARNING[product.status];
  if (!warning) {
    return element('span', { className: 'last-check', textContent: `· última ${elapsed}` });
  }
  return element('span', {
    className: 'last-check status-warning',
    textContent: `· ⚠ ${STATUS_LABEL[product.status]} ${elapsed}`,
    title: warning,
  });
}

function createRemoveButton(product) {
  const button = element('button', {
    className: 'remove',
    textContent: '×',
    title: 'Parar de monitorar',
    ariaLabel: `Parar de monitorar ${product.title}`,
  });
  button.addEventListener('click', async () => {
    if (await confirmRemoval(product.title)) await removeProduct(product.asin);
  });
  return button;
}

/** Cria um elemento HTML; filhos nulos são ignorados. */
function element(tag, properties = {}, children = []) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children.filter((child) => child !== null));
  return node;
}
