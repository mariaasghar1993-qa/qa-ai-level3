import { test, expect } from '../../src/fixtures/api.fixture';
import { parsePrice } from '../../src/utils/apiAssertions';

test.describe('Catalogue API', () => {
  test('[AE-06][P0] GET productsList returns a valid, internally consistent catalogue', { tag: ['@AE-06', '@P0', '@api', '@smoke'] }, async ({ api }) => {
    const { httpStatus, body } = await api.getProducts();

    expect(httpStatus, 'transport status').toBe(200);
    expect(body.products.length, 'catalogue is not empty').toBeGreaterThan(0);

    const ids = body.products.map((p) => p.id);
    expect(new Set(ids).size, 'product ids are unique').toBe(ids.length);

    for (const product of body.products) {
      expect(parsePrice(product.price), `price of product ${product.id}`).toBeGreaterThan(0);
    }
  });

  test('[AE-10][P1] brandsList agrees with productsList for every product', { tag: ['@AE-10', '@P1', '@api'] }, async ({ api }) => {
    const [{ body: productsBody }, { httpStatus, body: brandsBody }] = await Promise.all([api.getProducts(), api.getBrands()]);

    expect(httpStatus, 'transport status').toBe(200);

    // Observed 2026-11-19: brandsList is a product-id to brand mapping (brand names repeat).
    const brandById = new Map(brandsBody.brands.map((b) => [b.id, b.brand]));
    expect(brandsBody.brands.length, 'one brand entry per product').toBe(productsBody.products.length);
    for (const product of productsBody.products) {
      expect(brandById.get(product.id), `brand of product ${product.id}`).toBe(product.brand);
    }
  });
});
