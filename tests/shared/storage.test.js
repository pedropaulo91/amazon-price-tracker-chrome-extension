import { describe, expect, it, vi } from 'vitest';
import {
  getProducts,
  isChecking,
  onStorageChange,
  removeProduct,
  saveProduct,
  setChecking,
  updateProduct,
} from '../../src/shared/storage.js';
import { ASIN, buildProduct, OTHER_ASIN } from '../helpers/fixtures.js';

describe('produtos', () => {
  it('começa sem nenhum produto', async () => {
    expect(await getProducts()).toEqual({});
  });

  it('grava na chave "products", indexando por ASIN', async () => {
    const product = buildProduct();
    await saveProduct(product);
    expect(await chrome.storage.local.get('products')).toEqual({ products: { [ASIN]: product } });
  });

  it('remove só o produto indicado', async () => {
    await saveProduct(buildProduct());
    await saveProduct(buildProduct({ asin: OTHER_ASIN }));
    await removeProduct(ASIN);
    expect(Object.keys(await getProducts())).toEqual([OTHER_ASIN]);
  });

  it('atualiza e devolve o produto', async () => {
    await saveProduct(buildProduct());
    const updated = await updateProduct(ASIN, (product) => {
      product.interval = 15;
    });
    expect(updated.interval).toBe(15);
    expect((await getProducts())[ASIN].interval).toBe(15);
  });

  it('não recria um produto que já foi removido', async () => {
    const change = vi.fn();
    expect(await updateProduct(ASIN, change)).toBeNull();
    expect(change).not.toHaveBeenCalled();
    expect(await getProducts()).toEqual({});
  });
});

describe('verificação em andamento', () => {
  it('é falsa até ser marcada', async () => {
    expect(await isChecking()).toBe(false);
    await setChecking(true);
    expect(await isChecking()).toBe(true);
  });
});

describe('onStorageChange', () => {
  it('avisa a cada gravação', async () => {
    const listener = vi.fn();
    onStorageChange(listener);
    await saveProduct(buildProduct());
    expect(listener).toHaveBeenCalledOnce();
  });
});
