import { readFile } from 'node:fs/promises';
import { test, expect } from '../../src/fixtures/ui.fixture';
import type { AccountPayload } from '../../src/api/client';
import type { App } from '../../src/pages/App';
import { expectBusinessResponse, parsePrice } from '../../src/utils/apiAssertions';
import { expectedAddressBlock, expectedUserDetail, rs } from '../../src/utils/oracles';
import { dummyPayment } from '../../src/utils/testData';

type Kind = 'delivery' | 'billing';

/** Compares every rendered line of an address block with the source fixture, field by field. */
async function expectAddress(app: App, kind: Kind, account: AccountPayload): Promise<void> {
  const expected = expectedAddressBlock(account);
  const fields = app.checkout.addressFields(kind);
  await expect(fields.title, `${kind} title`).toHaveText(kind === 'delivery' ? 'Your delivery address' : 'Your billing address');
  await expect(fields.fullName, `${kind} name`).toHaveText(expected.fullName);
  await expect(fields.company, `${kind} company`).toHaveText(expected.company);
  await expect(fields.address1, `${kind} address line 1`).toHaveText(expected.address1);
  await expect(fields.address2, `${kind} address line 2`).toHaveText(expected.address2);
  await expect(fields.cityStateZip, `${kind} city/state/zip`).toHaveText(expected.cityStateZip);
  await expect(fields.country, `${kind} country`).toHaveText(expected.country);
  await expect(fields.phone, `${kind} phone`).toHaveText(expected.phone);
}

test.describe('Checkout', () => {
  test('[AE-15][P0] flagship: a new customer searches, buys two products, checks addresses, downloads the invoice and the account is removed', {
    tag: ['@AE-15', '@AE-16', '@AE-17', '@P0', '@ui', '@checkout', '@flagship'],
  }, async ({ app, page, api, accounts }, testInfo) => {
    // Step 1: unique account and address fixture, no dependency on other tests.
    const account = accounts.prepare();
    const { body: catalogue } = await api.getProducts();
    const [apiFirst, apiSecond] = catalogue.products;
    if (!apiFirst || !apiSecond) throw new Error('The catalogue has fewer than two products');
    const first = { id: apiFirst.id, name: apiFirst.name, unitPrice: parsePrice(apiFirst.price) };
    const second = { id: apiSecond.id, name: apiSecond.name, unitPrice: parsePrice(apiSecond.price) };
    const firstQuantity = 4;
    const lineTotals = { first: first.unitPrice * firstQuantity, second: second.unitPrice * 1 };
    const grandTotal = lineTotals.first + lineTotals.second;

    await test.step('[AE-15] search a known live product and capture its displayed name and unit price', async () => {
      await app.products.goto();
      await app.products.search(first.name);
      await app.products.expectSearchResultsHeading();
      const shown = (await app.products.readCards()).find((card) => card.name === first.name);
      expect(shown, `search result for "${first.name}"`).toBeDefined();
      expect(shown?.price, 'displayed unit price equals the live catalogue price').toBe(rs(first.unitPrice));
    });

    await test.step('[AE-15] open the product, verify name and price, add quantity 4', async () => {
      await app.products.viewProductLink(first.id).click();
      await expect(app.details.name).toHaveText(first.name);
      await expect(app.details.price).toHaveText(rs(first.unitPrice));
      await app.details.addToCart(firstQuantity);
      await app.cartModal.viewCart();
      await app.cart.expectLine({ ...first, quantity: firstQuantity });
    });

    await test.step('[AE-15] add a second distinct product and verify both lines', async () => {
      await app.products.goto();
      await app.products.addToCart(second.id);
      await app.cartModal.viewCart();
      await expect(app.cart.rows).toHaveCount(2);
      await app.cart.expectLine({ ...first, quantity: firstQuantity });
      await app.cart.expectLine({ ...second, quantity: 1 });
    });

    await test.step('[AE-15] proceed to checkout as a guest and register the account', async () => {
      await app.cart.proceedToCheckout();
      await app.cart.chooseRegisterLoginInCheckoutDialog();
      await app.login.startSignup(account.name, account.email);
      await app.signup.expectOpenFor(account);
      await app.signup.fillAndSubmit(account);
      await app.signup.expectAccountCreatedAndContinue();
      await app.header.expectLoggedInAs(account.name);
    });

    await test.step('[AE-15] return to the cart: both items survived registration', async () => {
      await app.header.goToCart();
      await expect(app.cart.rows).toHaveCount(2);
      await app.cart.expectLine({ ...first, quantity: firstQuantity });
      await app.cart.expectLine({ ...second, quantity: 1 });
      await app.cart.proceedToCheckout();
      await app.checkout.expectOpen();
    });

    await test.step('[AE-16] delivery and billing addresses equal the fixture, field by field', async () => {
      await expectAddress(app, 'delivery', account);
      await expectAddress(app, 'billing', account);
    });

    await test.step('[AE-15] order review shows both lines and the correct grand total', async () => {
      for (const [item, quantity, total] of [
        [first, firstQuantity, lineTotals.first],
        [second, 1, lineTotals.second],
      ] as const) {
        const line = app.checkout.orderLine(item.name);
        await expect(line.locator('.cart_price')).toHaveText(rs(item.unitPrice));
        await expect(line.locator('.cart_quantity')).toHaveText(String(quantity));
        await expect(line.locator('.cart_total')).toHaveText(rs(total));
      }
      await expect(app.checkout.totalAmount).toHaveText(rs(grandTotal));
    });

    await test.step('[AE-15] place the order with dummy payment details only', async () => {
      await app.checkout.placeOrder('Automated practice order - dummy data');
      await app.payment.expectOpen();
      await app.payment.payWith(dummyPayment);
      await app.confirmation.expectPlaced();
      // The confirmation URL ends with the order total (assumptions-log V-45).
      await expect(page).toHaveURL(new RegExp(`/payment_done/${grandTotal}$`));
    });

    await test.step('[AE-17] download the invoice and validate it', async () => {
      const download = await app.confirmation.downloadInvoice();
      expect(download.suggestedFilename()).toBe('invoice.txt');
      expect(await download.failure(), 'download completed').toBeNull();
      const target = testInfo.outputPath('invoice.txt');
      await download.saveAs(target);
      const content = (await readFile(target, 'utf8')).trim();
      expect(content.length, 'invoice is not empty').toBeGreaterThan(0);
      // Format observed 2026-11-24 (assumptions-log V-45): "Hi <first> <last>, Your total purchase amount is <total>. Thank you".
      expect(content).toBe(`Hi ${account.firstname} ${account.lastname}, Your total purchase amount is ${grandTotal}. Thank you`);
      await testInfo.attach('invoice.txt', { path: target, contentType: 'text/plain' });
    });

    await test.step('[AE-15] delete the disposable account and verify it is gone', async () => {
      await page.getByTestId('continue-button').click();
      await app.deleteAccount.deleteViaHeader(app.header);
      expectBusinessResponse(await api.getUserDetailMessage(account.email), {
        responseCode: 404,
        message: 'Account not found with this email, try another email!',
      });
    });
  });

  test('[AE-16][P0] checkout shows the registered address as delivery and billing address, and the API agrees', {
    tag: ['@AE-16', '@P0', '@ui', '@checkout'],
  }, async ({ app, api, accounts }) => {
    const account = await accounts.create();
    const { body: catalogue } = await api.getProducts();
    const product = catalogue.products[0]!;

    await app.login.goto();
    await app.login.login(account.email, account.password);
    await app.header.expectLoggedInAs(account.name);

    await app.products.goto();
    await app.products.addToCart(product.id);
    await app.cartModal.viewCart();
    await app.cart.proceedToCheckout();
    await app.checkout.expectOpen();

    await expectAddress(app, 'delivery', account);
    await expectAddress(app, 'billing', account);

    const { body } = await api.getUserDetail(account.email);
    expect(body.user, 'the API holds the same address data').toMatchObject(expectedUserDetail(account));
  });
});
