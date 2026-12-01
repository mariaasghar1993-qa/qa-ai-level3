import { test, expect } from '../../src/fixtures/ui.fixture';
import { parsePrice } from '../../src/utils/apiAssertions';

/** The first two products of the live catalogue (distinct by id and name). */
async function liveProducts(api: { getProducts(): Promise<{ body: { products: Array<{ id: number; name: string; price: string }> } }> }) {
  const { body } = await api.getProducts();
  const [a, b] = body.products;
  if (!a || !b) throw new Error('The catalogue has fewer than two products');
  return [
    { id: a.id, name: a.name, unitPrice: parsePrice(a.price) },
    { id: b.id, name: b.name, unitPrice: parsePrice(b.price) },
  ] as const;
}

test.describe('Cart', () => {
  test('[AE-11][P0] two products added from the list appear with correct prices, quantities and totals', { tag: ['@AE-11', '@P0', '@ui', '@cart', '@smoke'] }, async ({ app, api }) => {
    const [first, second] = await liveProducts(api);

    await app.products.goto();
    await app.products.addToCart(first.id);
    await app.cartModal.continueShopping();
    await app.products.addToCart(second.id);
    await app.cartModal.viewCart();

    await expect(app.cart.rows).toHaveCount(2);
    await app.cart.expectLine({ ...first, quantity: 1 });
    await app.cart.expectLine({ ...second, quantity: 1 });
  });

  test('[AE-12][P0] quantity 4 gives a line total of four times the unit price', { tag: ['@AE-12', '@P0', '@ui', '@cart'] }, async ({ app, api }) => {
    const [product] = await liveProducts(api);

    await app.details.goto(product.id);
    expect(await app.details.readUnitPrice(), 'details page price equals the API price').toBe(product.unitPrice);
    await app.details.addToCart(4);
    await app.cartModal.expectVisible();
    await app.cartModal.viewCart();

    await expect(app.cart.rows).toHaveCount(1);
    await app.cart.expectLine({ ...product, quantity: 4 });
  });

  // Boundary: 10 is above the usual range but the site accepts it (assumptions-log V-43b). Zero, negative and non-numeric
  // quantities are not officially supported, so no behaviour is asserted for them.
  test('[AE-12][P0] an unusual but accepted quantity of 10 is calculated correctly', { tag: ['@AE-12', '@P0', '@ui', '@cart', '@boundary'] }, async ({ app, api }) => {
    const [, product] = await liveProducts(api);

    await app.details.goto(product.id);
    await app.details.addToCart(10);
    await app.cartModal.viewCart();

    await app.cart.expectLine({ ...product, quantity: 10 });
  });

  test('[AE-13][P0] removing a product leaves the other one intact, and removing the last empties the cart', { tag: ['@AE-13', '@P0', '@ui', '@cart'] }, async ({ app, api }) => {
    const [first, second] = await liveProducts(api);

    await app.products.goto();
    await app.products.addToCart(first.id);
    await app.cartModal.continueShopping();
    await app.products.addToCart(second.id);
    await app.cartModal.viewCart();
    await expect(app.cart.rows).toHaveCount(2);

    await app.cart.remove(first.id);
    await expect(app.cart.rows).toHaveCount(1);
    await app.cart.expectLine({ ...second, quantity: 1 });

    await app.cart.remove(second.id);
    await expect(app.cart.emptyMessage).toBeVisible();
    await expect(app.cart.emptyMessage).toContainText('Cart is empty!');
  });

  test('[AE-14][P0] a guest cart is still there after logging in', { tag: ['@AE-14', '@P0', '@ui', '@cart'] }, async ({ app, api, accounts }) => {
    const [product] = await liveProducts(api);
    const account = await accounts.create();

    await app.products.goto();
    await app.products.addToCart(product.id);
    await app.cartModal.continueShopping();

    await app.login.goto();
    await app.login.login(account.email, account.password);
    await app.header.expectLoggedInAs(account.name);

    await app.cart.goto();
    await expect(app.cart.rows).toHaveCount(1);
    await app.cart.expectLine({ ...product, quantity: 1 });
  });
});
