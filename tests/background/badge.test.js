import { describe, expect, it } from 'vitest';
import { refreshDropBadge } from '../../src/background/badge.js';
import { saveProduct } from '../../src/shared/storage.js';
import { buildProduct } from '../helpers/fixtures.js';

describe('refreshDropBadge', () => {
  it('conta só os produtos em queda', async () => {
    await saveProduct(buildProduct({ asin: 'A', lastPrice: 90 }));
    await saveProduct(buildProduct({ asin: 'B', lastPrice: 50 }));
    await saveProduct(buildProduct({ asin: 'C', lastPrice: 99.5 }));
    await refreshDropBadge();
    expect(chrome.action.setBadgeText).toHaveBeenCalledWith({ text: '2' });
  });

  it('limpa o contador quando não há quedas', async () => {
    await saveProduct(buildProduct());
    await refreshDropBadge();
    expect(chrome.action.setBadgeText).toHaveBeenCalledWith({ text: '' });
  });
});
