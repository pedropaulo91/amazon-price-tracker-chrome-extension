// Controlador do popup: liga os botões às ações e mantém a tela em dia com o armazenamento.

import { MessageType } from '../shared/constants.js';
import { createProduct, discountSinceAdded, hasPriceDrop } from '../shared/product.js';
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
  },
  otherColumn: {
    section: document.getElementById('other-column'),
    count: document.getElementById('other-count'),
    list: document.getElementById('other-list'),
  },
  emptyMessage: document.getElementById('empty-message'),
  summary: document.getElementById('summary'),
};

/** Aba ativa, quando ela exibe um produto da Amazon.com.br: { tabId, asin }. */
let activeProductTab = null;

async function render() {
  const [productsByAsin, checking] = await Promise.all([getProducts(), isChecking()]);
  const products = Object.values(productsByAsin).sort(byBiggestDiscountThenNewest);

  renderProductList(products);
  renderCheckNowButton(checking, products.length);
  renderTrackButton(productsByAsin);
}

/** Produtos em queda primeiro, do maior para o menor desconto percentual; os demais, do cadastro mais recente ao mais antigo. */
function byBiggestDiscountThenNewest(a, b) {
  return discountSinceAdded(b) - discountSinceAdded(a) || b.addedAt - a.addedAt;
}

function renderProductList(products) {
  renderColumn(view.dropColumn, products.filter(hasPriceDrop));
  renderColumn(
    view.otherColumn,
    products.filter((product) => !hasPriceDrop(product)),
  );
  view.emptyMessage.hidden = products.length > 0;
  view.summary.textContent = products.length > 0 ? `${products.length} produto(s) monitorado(s)` : '';
}

/** Uma coluna sem produtos fica oculta, e a outra ocupa toda a largura. */
function renderColumn({ section, count, list }, products) {
  list.replaceChildren(...products.map(createProductItem));
  count.textContent = products.length;
  section.hidden = products.length === 0;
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
  onStorageChange(render);

  render();
}

init();
