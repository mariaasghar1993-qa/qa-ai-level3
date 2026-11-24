import { test, expect } from '../../src/fixtures/api.fixture';
import { ProductsPage } from '../../src/pages/ProductsPage';

test.describe('UI/API consistency', () => {
  test('[AE-24][P1] product catalogue shown in the UI equals the API data', { tag: ['@AE-24', '@AE-06', '@AE-10', '@P1', '@integration'] }, async ({ api, page }) => {
    const { body } = await api.getProducts();
    const products = body.products;

    const productsPage = new ProductsPage(page);
    await productsPage.goto();

    await test.step('product total and every name/price pair match', async () => {
      const uiCards = await productsPage.cards(products.length);
      const toKey = (c: { name: string; price: string }) => `${c.name} | ${c.price}`;
      expect(uiCards.map(toKey).sort()).toEqual(products.map(toKey).sort());
    });

    await test.step('sidebar brand counts match API brand counts', async () => {
      const expected: Record<string, number> = {};
      for (const p of products) expected[p.brand] = (expected[p.brand] ?? 0) + 1;
      expect(await productsPage.brandCounts()).toEqual(expected);
    });
  });
});
