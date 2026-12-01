import { test, expect } from '../../src/fixtures/ui.fixture';
import { parsePrice } from '../../src/utils/apiAssertions';

// FI-01 (script fault). In this, its correct state, the test passes. The exercise changes ONE expectation on a dedicated branch
// (docs/fault-injection.md), observes the failure, lets the RCA classify it, and then repairs the line. No product behaviour is touched.
test.describe('Fault-injection target: cart arithmetic', () => {
  test('[FI-01][P1] the cart line total equals the unit price times the chosen quantity', { tag: ['@FI-01', '@P1', '@ui', '@fault-injection'] }, async ({ app, api }) => {
    const { body } = await api.getProducts();
    const product = body.products[0];
    if (!product) throw new Error('The catalogue is empty');
    const unitPrice = parsePrice(product.price);
    const quantity = 3;

    await app.details.goto(product.id);
    await app.details.addToCart(quantity);
    await app.cartModal.viewCart();

    await expect(app.cart.row(product.id).locator('.cart_total_price')).toHaveText(`Rs. ${unitPrice * (quantity + 1)}`);
  });
});
