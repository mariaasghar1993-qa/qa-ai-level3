import { test, expect } from '../../src/fixtures/ui.fixture';
import { CATEGORY_IDS } from '../../src/pages/ProductsPage';
import { matchesSearchTerm } from '../../src/utils/oracles';

test.describe('Product catalogue', () => {
  test('[AE-06][P0] the product list and a product detail page show the live catalogue data', { tag: ['@AE-06', '@P0', '@ui', '@catalog', '@smoke'] }, async ({ app, page, api }) => {
    const { body } = await api.getProducts();
    const first = body.products[0]!;

    await test.step('Products page lists every product in the API', async () => {
      await app.open();
      await app.header.goToProducts();
      await expect(app.products.cardLocator()).toHaveCount(body.products.length);
    });

    await test.step('first product detail page matches the API record', async () => {
      await app.products.viewProductLink(first.id).click();
      await expect(page).toHaveURL(new RegExp(`/product_details/${first.id}$`));
      await expect(app.details.name).toHaveText(first.name);
      await expect(app.details.price).toHaveText(first.price);
      await expect(app.details.detail('Category')).toContainText(`${first.category.usertype.usertype} > ${first.category.category}`);
      await expect(app.details.detail('Brand')).toContainText(first.brand);
      // Availability and condition are not part of the API; only their presence with a value is asserted.
      await expect(app.details.detail('Availability')).toHaveText(/Availability:\s*\S+/);
      await expect(app.details.detail('Condition')).toHaveText(/Condition:\s*\S+/);
    });
  });
});

test.describe('Search', () => {
  for (const term of ['top', 'tshirt']) {
    test(`[AE-07][P0] searching "${term}" shows exactly the relevant products`, { tag: ['@AE-07', '@P0', '@ui', '@catalog', ...(term === 'top' ? ['@smoke'] : [])] }, async ({ app, api }) => {
      const [{ body: all }, { body: apiSearch }] = await Promise.all([api.getProducts(), api.searchProducts(term)]);
      const expectedNames = all.products.filter((p) => matchesSearchTerm(p, term)).map((p) => p.name).sort();

      await app.products.goto();
      await app.products.search(term);
      await app.products.expectSearchResultsHeading();
      await expect(app.products.cardLocator()).toHaveCount(expectedNames.length);

      const shown = await app.products.readCards();
      expect(shown.map((c) => c.name).sort(), 'UI result set equals the independently computed relevant set').toEqual(expectedNames);
      expect(shown.map((c) => c.name).sort(), 'UI result set equals the API search result').toEqual(apiSearch.products.map((p) => p.name).sort());
      const priceByName = new Map(all.products.map((p) => [p.name, p.price]));
      for (const card of shown) expect(card.price, `price of ${card.name}`).toBe(priceByName.get(card.name));
    });
  }

  test('[AE-08][P1] a search with no match shows the results heading and zero products', { tag: ['@AE-08', '@P1', '@ui', '@catalog', '@negative'] }, async ({ app }) => {
    await app.products.goto();
    await app.products.search('zzzzqqqq');
    await app.products.expectSearchResultsHeading();
    await expect(app.products.cardLocator()).toHaveCount(0);
  });

  // Observed 2026-11-24 (assumptions-log V-46): an empty search submits ?search= and shows the full catalogue.
  test('[AE-08][P1] an empty search shows the full catalogue, not an empty result', { tag: ['@AE-08', '@P1', '@ui', '@catalog', '@negative'] }, async ({ app, api }) => {
    const { body } = await api.getProducts();
    await app.products.goto();
    await app.products.search('');
    await expect(app.products.listHeading).toHaveText(/^All Products$/i);
    await expect(app.products.cardLocator()).toHaveCount(body.products.length);
  });
});

test.describe('Category and brand filtering', () => {
  const categories = [
    { group: 'women', id: CATEGORY_IDS.women.dress, usertype: 'Women', category: 'Dress' },
    { group: 'men', id: CATEGORY_IDS.men.jeans, usertype: 'Men', category: 'Jeans' },
  ] as const;

  test('[AE-09][P1] each sub-category page shows its own heading and only its own products', { tag: ['@AE-09', '@P1', '@ui', '@catalog'] }, async ({ app, api }) => {
    const { body } = await api.getProducts();
    await app.products.goto();

    const seen: string[][] = [];
    for (const c of categories) {
      await test.step(`${c.usertype} > ${c.category}`, async () => {
        const expected = body.products
          .filter((p) => p.category.usertype.usertype === c.usertype && p.category.category === c.category)
          .map((p) => p.name)
          .sort();
        await app.products.openCategory(c.group, c.id);
        // The heading follows the sub-category actually clicked (resolves published-case contradiction C-01).
        await expect(app.products.listHeading).toHaveText(new RegExp(`^${c.usertype} - ${c.category} Products$`, 'i'));
        await expect(app.products.cardLocator()).toHaveCount(expected.length);
        const shown = (await app.products.readCards()).map((card) => card.name).sort();
        expect(shown).toEqual(expected);
        seen.push(shown);
      });
    }
    expect(seen[0], 'the two categories show different sets').not.toEqual(seen[1]);
  });

  test('[AE-10][P1] each brand page shows its own heading and only that brand\'s products', { tag: ['@AE-10', '@P1', '@ui', '@catalog'] }, async ({ app, api }) => {
    const { body } = await api.getProducts();
    const brands = [...new Set(body.products.map((p) => p.brand))].slice(0, 2);
    await app.products.goto();
    const sidebar = await app.products.brandCounts();

    for (const brand of brands) {
      await test.step(`brand ${brand}`, async () => {
        const expected = body.products.filter((p) => p.brand === brand).map((p) => p.name).sort();
        await app.products.openBrand(brand);
        await expect(app.products.listHeading).toHaveText(new RegExp(`^Brand - ${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} Products$`, 'i'));
        await expect(app.products.cardLocator()).toHaveCount(expected.length);
        expect((await app.products.readCards()).map((c) => c.name).sort()).toEqual(expected);
        expect(sidebar[brand], 'sidebar count equals API count').toBe(expected.length);
      });
    }
  });
});
