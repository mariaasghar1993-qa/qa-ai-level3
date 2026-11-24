import { test, expect } from '../../src/fixtures/ui.fixture';

test.describe('Ancillary features', () => {
  test('[AE-18][P1] a review submitted on a product page is acknowledged', { tag: ['@AE-18', '@P1', '@ui', '@ancillary'] }, async ({ app, api }) => {
    const { body } = await api.getProducts();
    const product = body.products[0]!;

    await app.details.goto(product.id);
    // The success text is already in the page source before any action (V-33), so visibility after submit is the oracle.
    await expect(app.details.reviewSuccess).toBeHidden();
    await app.details.submitReview({ name: 'QA Reviewer', email: 'qa.reviewer@example.com', text: 'Automated practice review.' });
    await expect(app.details.reviewSuccess).toBeVisible();
    await expect(app.details.reviewSuccess).toContainText('Thank you for your review.');
  });

  test('[AE-19][P1] the contact form accepts a message with a file upload', { tag: ['@AE-19', '@P1', '@ui', '@ancillary'] }, async ({ app, page }) => {
    await app.contact.goto();
    await app.contact.fill({ name: 'QA Contact', email: 'qa.contact@example.com', subject: 'Practice subject', message: 'Automated practice message.' });
    await app.contact.attach({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('dummy upload content') });
    await expect(app.contact.successMessage).toBeHidden();

    const dialogText = await app.contact.submitAndAcceptDialog();
    expect(dialogText).toBe('Press OK to proceed!');

    await expect(app.contact.successMessage).toBeVisible();
    await expect(app.contact.successMessage).toContainText('Success! Your details have been submitted successfully.');

    await page.locator('a.btn.btn-success[href="/"]').click();
    await expect(page).toHaveURL(/automationexercise\.com\/?$/);
  });

  test('[AE-19][P1] the contact form without an email is blocked by the browser and nothing is submitted', { tag: ['@AE-19', '@P1', '@ui', '@ancillary', '@negative', '@edge'] }, async ({ app, page }) => {
    let dialogSeen = false;
    page.on('dialog', async (dialog) => {
      dialogSeen = true;
      await dialog.dismiss();
    });

    await app.contact.goto();
    await app.contact.fill({ name: 'QA Contact', email: '', subject: 'Practice subject', message: 'Automated practice message.' });
    await page.getByTestId('submit-button').click();

    await expect.poll(() => app.contact.emailInput.evaluate((el) => (el as HTMLInputElement).validity.valueMissing)).toBe(true);
    await expect(app.contact.successMessage).toBeHidden();
    expect(dialogSeen, 'no confirmation dialog for an invalid form').toBe(false);
  });

  test('[AE-20][P2] subscribing from the home page and from the cart page is acknowledged', { tag: ['@AE-20', '@P2', '@ui', '@ancillary'] }, async ({ app }) => {
    await test.step('home page', async () => {
      await app.open('/');
      await expect(app.subscription.success).toBeHidden();
      await app.subscription.subscribe('qa.subscriber@example.com');
      await app.subscription.expectSuccess();
    });

    await test.step('cart page', async () => {
      await app.cart.goto();
      await expect(app.subscription.success).toBeHidden();
      await app.subscription.subscribe('qa.subscriber@example.com');
      await app.subscription.expectSuccess();
    });
  });

  test('[AE-21][P2] a recommended item can be added to the cart', { tag: ['@AE-21', '@P2', '@ui', '@ancillary'] }, async ({ app, page, api }) => {
    const { body } = await api.getProducts();
    await app.open('/');

    await expect(page.getByRole('heading', { name: 'Recommended Items' })).toBeVisible();
    const recommended = page.locator('#recommended-item-carousel .item.active a.add-to-cart').first();
    await expect(recommended).toBeVisible();
    const id = Number(await recommended.getAttribute('data-product-id'));
    const expected = body.products.find((p) => p.id === id);
    expect(expected, `recommended product ${id} exists in the live catalogue`).toBeDefined();

    await page.waitForLoadState('load');
    await recommended.click();
    await app.cartModal.expectVisible();
    await app.cartModal.viewCart();

    await expect(app.cart.rows).toHaveCount(1);
    await expect(app.cart.row(id).locator('.cart_description h4 a')).toHaveText(expected!.name);
    await expect(app.cart.row(id).locator('.cart_price p')).toHaveText(expected!.price);
  });
});
