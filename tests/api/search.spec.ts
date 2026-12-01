import { test, expect } from '../../src/fixtures/api.fixture';
import type { Product } from '../../src/api/schemas';
import { expectBusinessResponse } from '../../src/utils/apiAssertions';

// Oracle observed 2026-11-20: a product matches when the term is contained (case-insensitive) in its name or category.
const matches = (product: Product, term: string): boolean => {
  const t = term.toLowerCase();
  return product.name.toLowerCase().includes(t) || product.category.category.toLowerCase().includes(t);
};

test.describe('Search API', () => {
  for (const term of ['top', 'tshirt', 'jean']) {
    test(`[AE-07][P0] searchProduct "${term}" returns exactly the relevant products`, { tag: ['@AE-07', '@P0', '@api', ...(term === 'top' ? ['@smoke'] : [])] }, async ({ api }) => {
      const [{ body: all }, { httpStatus, body: found }] = await Promise.all([api.getProducts(), api.searchProducts(term)]);

      expect(httpStatus, 'transport status').toBe(200);
      expect(found.products.length, 'search has results').toBeGreaterThan(0);
      for (const product of found.products) {
        expect(matches(product, term), `"${product.name}" is relevant to "${term}"`).toBe(true);
      }

      // Relevance (no false positives) is checked above; this checks completeness (no missed products).
      const expectedIds = all.products.filter((p) => matches(p, term)).map((p) => p.id).sort((a, b) => a - b);
      const returnedIds = found.products.map((p) => p.id).sort((a, b) => a - b);
      expect(returnedIds).toEqual(expectedIds);
    });
  }

  test('[AE-07][P0] searchProduct is case-insensitive', { tag: ['@AE-07', '@P0', '@api'] }, async ({ api }) => {
    const [lower, upper] = await Promise.all([api.searchProducts('top'), api.searchProducts('TOP')]);
    expect(upper.body.products.map((p) => p.id)).toEqual(lower.body.products.map((p) => p.id));
  });

  test('[AE-08][P1] searchProduct with no match returns an empty list', { tag: ['@AE-08', '@P1', '@api', '@negative'] }, async ({ api }) => {
    const { httpStatus, body } = await api.searchProducts('zzzzqqqq');
    expect(httpStatus, 'transport status').toBe(200);
    expect(body.products).toEqual([]);
  });

  test('[AE-08][P1] searchProduct without search_product is a documented 400', { tag: ['@AE-08', '@P1', '@api', '@negative'] }, async ({ api }) => {
    const response = await api.searchProductsWithoutTerm();
    expectBusinessResponse(response, {
      responseCode: 400,
      message: 'Bad request, search_product parameter is missing in POST request.',
    });
  });
});
