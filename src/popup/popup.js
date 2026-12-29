// Controlador do popup: liga os botões às ações e mantém a tela em dia com o armazenamento.

import { MessageType } from '../shared/constants.js';
import { createProduct, discountSinceAdded, hasPriceDrop, matchesSearch } from '../shared/product.js';
import { getProducts, isChecking, onStorageChange, saveProduct } from '../shared/storage.js';
import { findActiveProductTab, readProductFromTab } from './active-tab.js';
import { createProductItem } from './product-item.js';

const Message = Object.freeze({
  TRACK: 'Monitorar este produto',
  ALREADY_TRACKED: '✓ Este produto já está sendo monitorado',
  CHECK_NOW: 'Verificar agora',
  CHECKING: 'Verificando…',
  PRICE_NOT_FOUND:
    'Não encontrei o preço nesta página. O produto pode estar indisponível ou exigir a escolha de uma variação.',
  PAGE_UNREADABLE: 'Não foi possível ler esta página. Recarregue-a e tente de novo.',
});

const view = {
  checkNowButton: document.getElementById('check-now'),
  currentProductSection: document.getElementById('current-product'),
  trackButton: document.getElementById('track'),
  trackError: document.getElementById('track-error'),
  dropColumn: {
    section: document.getElementById('drop-column'),
    count: document.getElementById('drop-count'),
    list: document.getElementById('drop-list'),
    noResults: document.getElementById('drop-no-results'),
  },
  otherColumn: {
    section: document.getElementById('other-column'),
    count: document.getElementById('other-count'),
    list: document.getElementById('other-list'),
    noResults: document.getElementById('other-no-results'),
  },
  searchBar: document.getElementById('search-bar'),
  search: document.getElementById('search'),
  columns: document.getElementById('columns'),
  emptyMessage: document.getElementById('empty-message'),
  summary: document.getElementById('summary'),
};

/** Aba ativa, quando ela exibe um produto da Amazon.com.br: { tabId, asin }. */
let activeProductTab = null;

/** Produtos da última renderização, já ordenados: a pesquisa filtra esta lista sem reler o armazenamento. */
let products = [];

async function render() {
  const [productsByAsin, checking] = await Promise.all([getProducts(), isChecking()]);
  products = Object.values(productsByAsin).sort(byBiggestDiscountThenNewest);

  renderProductList();
  renderCheckNowButton(checking, products.length);
  renderTrackButton(productsByAsin);
}

/** Produtos em queda primeiro, do maior para o menor desconto percentual; os demais, do cadastro mais recente ao mais antigo. */
function byBiggestDiscountThenNewest(a, b) {
  return discountSinceAdded(b) - discountSinceAdded(a) || b.addedAt - a.addedAt;
}

function renderProductList() {
  const query = view.search.value;
  const matching = products.filter((product) => matchesSearch(product, query));
  const withDrop = (list) => list.filter(hasPriceDrop);
  const withoutDrop = (list) => list.filter((product) => !hasPriceDrop(product));

  renderColumn(view.dropColumn, withDrop(products), withDrop(matching));
  renderColumn(view.otherColumn, withoutDrop(products), withoutDrop(matching));
  view.searchBar.hidden = products.length === 0;
  view.emptyMessage.hidden = products.length > 0;
  view.summary.textContent = products.length > 0 ? `${products.length} produto(s) monitorado(s)` : '';
}

/**
 * Enquanto houver texto na pesquisa, a área das colunas não fica menor do que era antes dela,
 * para que o popup não mude de altura a cada letra. Limpar o campo devolve a altura natural.
 */
function onSearchInput() {
  const searching = view.search.value.trim() !== '';
  if (!searching) {
    view.columns.style.minHeight = '';
  } else if (!view.columns.style.minHeight) {
    view.columns.style.minHeight = `${view.columns.offsetHeight}px`;
  }
  renderProductList();
}

/**
 * A visibilidade da coluna depende de todos os seus produtos, e não só dos encontrados,
 * para que a largura do popup não mude enquanto se digita a pesquisa.
 */
function renderColumn({ section, count, list, noResults }, columnProducts, matchingProducts) {
  list.replaceChildren(...matchingProducts.map(createProductItem));
  count.textContent = matchingProducts.length;
  noResults.hidden = matchingProducts.length > 0;
  section.hidden = columnProducts.length === 0;
}

function renderCheckNowButton(checking, productCount) {
  view.checkNowButton.disabled = checking || productCount === 0;
  view.checkNowButton.textContent = checking ? Message.CHECKING : Message.CHECK_NOW;
}

function renderTrackButton(productsByAsin) {
  if (!activeProductTab) return;

  const alreadyTracked = activeProductTab.asin in productsByAsin;
  view.currentProductSection.hidden = false;
  view.trackButton.disabled = alreadyTracked;
  view.trackButton.textContent = alreadyTracked ? Message.ALREADY_TRACKED : Message.TRACK;
}

async function trackActiveProduct() {
  hideTrackError();
  view.trackButton.disabled = true;

  let pageData;
  try {
    pageData = await readProductFromTab(activeProductTab.tabId);
  } catch {
    showTrackError(Message.PAGE_UNREADABLE);
    return;
  }
  if (pageData.price === null) {
    showTrackError(Message.PRICE_NOT_FOUND);
    return;
  }

  await saveProduct(createProduct({ asin: activeProductTab.asin, ...pageData }));
}

function showTrackError(text) {
  view.trackError.textContent = text;
  view.trackError.hidden = false;
  view.trackButton.disabled = false;
}

function hideTrackError() {
  view.trackError.hidden = true;
}

function requestCheckNow() {
  view.checkNowButton.disabled = true;
  // O service worker pode ser encerrado antes de responder; o resultado chega pelo armazenamento.
  chrome.runtime.sendMessage({ type: MessageType.CHECK_NOW }).catch(() => {});
}

async function init() {
  activeProductTab = await findActiveProductTab();

  view.trackButton.addEventListener('click', trackActiveProduct);
  view.checkNowButton.addEventListener('click', requestCheckNow);
  view.search.addEventListener('input', onSearchInput);
  onStorageChange(render);

  render();
}

init();
