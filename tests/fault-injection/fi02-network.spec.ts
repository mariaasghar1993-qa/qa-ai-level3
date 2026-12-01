import { test, expect } from '../../src/fixtures/ui.fixture';

// FI-02 (network fault). The fault exists only inside this test's own browser context and only when FI_FAULT=network is set.
// Without the flag the test is an ordinary add-to-cart check and passes. The site itself is never changed or attacked: one
// add-to-cart request is answered locally by Playwright's route interception, so the request never reaches the site.
test.describe('Fault-injection target: add to cart', () => {
  test('[FI-02][P1] adding a product from the list shows the added-to-cart confirmation', { tag: ['@FI-02', '@P1', '@ui', '@fault-injection'] }, async ({ app, api, page }) => {
    const { body } = await api.getProducts();
    const product = body.products[0];
    if (!product) throw new Error('The catalogue is empty');

    if (process.env.FI_FAULT === 'network') {
      test.info().annotations.push({ type: 'fault-injection', description: 'FI-02 network: the add_to_cart request is answered with HTTP 503 by page.route (local test context only)' });
      await page.route('**/add_to_cart/*', (route) =>
        route.fulfill({ status: 503, contentType: 'text/html', headers: { 'x-fault-injection': 'FI-02' }, body: '<html><body>Synthetic 503 produced by the test (FI-02)</body></html>' }),
      );
    }

    await app.products.goto();
    await app.products.addToCart(product.id);
    await app.cartModal.expectVisible();
  });
});
