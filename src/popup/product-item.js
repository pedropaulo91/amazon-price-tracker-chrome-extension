// Monta o item da lista (<li>) de um produto monitorado.

import { CHECK_INTERVALS_MINUTES, ProductStatus } from '../shared/constants.js';
import { productUrl } from '../shared/amazon.js';
import { formatBRL, formatInterval, formatPercent, timeAgo } from '../shared/format.js';
import { changeSinceAdded, checkIntervalOf, dismissPriceDrop, hasPriceDrop } from '../shared/product.js';
import { removeProduct, updateProduct } from '../shared/storage.js';

const FALLBACK_IMAGE = chrome.runtime.getURL('icons/icon48.png');

const STATUS_WARNING = {
  [ProductStatus.UNAVAILABLE]: 'Sem preço no momento (indisponível?)',
  [ProductStatus.BLOCKED]: 'A Amazon pediu verificação; nova tentativa na próxima rodada',
  [ProductStatus.ERROR]: 'Falha ao consultar a página',
};

export function createProductItem(product) {
  const details = element('div', {}, [
    createDropAlert(product),
    createTitleLink(product),
    createPriceLine(product),
    createPriceSummary(product),
    createStatusWarning(product),
    createIntervalPicker(product),
  ]);

  const className = hasPriceDrop(product) ? 'has-drop' : '';
  return element('li', { className }, [createThumbnail(product), details, createRemoveButton(product)]);
}

/** Aviso em destaque exibido enquanto o preço estiver abaixo do cadastro e o aviso não tiver sido dispensado. */
function createDropAlert(product) {
  if (!hasPriceDrop(product)) return null;

  const { initialPrice, lastPrice } = product;
  const percentOff = formatPercent(1 - lastPrice / initialPrice);
  const message = element('div', {}, [
    element('strong', { textContent: `Preço caiu ${percentOff}!` }),
    element('div', { textContent: `De ${formatBRL(initialPrice)} por ${formatBRL(lastPrice)}` }),
  ]);

  const dismissButton = element('button', { className: 'dismiss', textContent: '×', title: 'Dispensar aviso' });
  dismissButton.addEventListener('click', () => updateProduct(product.asin, dismissPriceDrop));

  return element('div', { className: 'drop-alert' }, [message, dismissButton]);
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
  return element('div', { className: 'price' }, [currentPrice, createChangeBadge(product)]);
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
  return element('div', { className: 'meta', textContent: parts.join(' · ') });
}

function createStatusWarning(product) {
  const warning = STATUS_WARNING[product.status];
  return warning ? element('div', { className: 'meta', textContent: warning }) : null;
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

  return element('label', { className: 'meta interval' }, [
    'Verificar a cada ',
    select,
    ` · última ${timeAgo(product.lastChecked)}`,
  ]);
}

function createRemoveButton(product) {
  const button = element('button', { className: 'remove', textContent: '×', title: 'Parar de monitorar' });
  button.addEventListener('click', () => removeProduct(product.asin));
  return button;
}

/** Cria um elemento HTML; filhos nulos são ignorados. */
function element(tag, properties = {}, children = []) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children.filter((child) => child !== null));
  return node;
}
