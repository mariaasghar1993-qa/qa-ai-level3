import { test, expect } from '../../src/fixtures/ui.fixture';
import { expectedUserDetail } from '../../src/utils/oracles';
import { expectBusinessResponse } from '../../src/utils/apiAssertions';
import { nonExistentEmail } from '../../src/utils/testData';

test.describe('Registration and account management', () => {
  test('[AE-01][P0] a new customer can register through the UI and the stored data matches', { tag: ['@AE-01', '@P0', '@ui', '@auth'] }, async ({ app, page, api, accounts }) => {
    const account = accounts.prepare();

    await test.step('register with a unique account', async () => {
      await app.login.goto();
      await app.login.startSignup(account.name, account.email);
      await app.signup.expectOpenFor(account);
      await app.signup.fillAndSubmit(account);
      await app.signup.expectAccountCreatedAndContinue();
    });

    await test.step('user is logged in under the registered name', async () => {
      await expect(page).toHaveURL(/automationexercise\.com\/?$/);
      await app.header.expectLoggedInAs(account.name);
    });

    await test.step('stored account details equal what was typed (API read-back)', async () => {
      const { body } = await api.getUserDetail(account.email);
      expect(body.user).toMatchObject(expectedUserDetail(account, 'ui'));
    });

    await test.step('deleting the account through the UI removes it', async () => {
      await app.deleteAccount.deleteViaHeader(app.header);
      expectBusinessResponse(await api.getUserDetailMessage(account.email), {
        responseCode: 404,
        message: 'Account not found with this email, try another email!',
      });
    });
  });

  test('[AE-01][P0] signup without a name is blocked and no account is created', { tag: ['@AE-01', '@P0', '@ui', '@auth', '@negative'] }, async ({ app, page, api }) => {
    const email = nonExistentEmail();
    await app.login.goto();
    await app.login.startSignup('', email);

    // The browser blocks the empty required field, so the signup step never advances.
    await expect.poll(() => app.login.signupNameInput.evaluate((el) => (el as HTMLInputElement).validity.valueMissing)).toBe(true);
    await expect(page).toHaveURL(/\/login$/);
    expectBusinessResponse(await api.getUserDetailMessage(email), {
      responseCode: 404,
      message: 'Account not found with this email, try another email!',
    });
  });
});

test.describe('Login and logout', () => {
  test('[AE-02][P0] valid login shows the user name, and logout ends the session', { tag: ['@AE-02', '@P0', '@ui', '@auth', '@smoke'] }, async ({ app, accounts }) => {
    const account = await accounts.create();

    await app.login.goto();
    await app.login.login(account.email, account.password);
    await app.header.expectLoggedInAs(account.name);

    await app.header.logoutLink.click();
    await app.login.expectLoginFormVisible();
    await expect(app.header.loggedInAs).toHaveCount(0);
    await expect(app.header.logoutLink).toHaveCount(0);
  });

  test('[AE-03][P0] login with an unknown email is rejected', { tag: ['@AE-03', '@P0', '@ui', '@auth', '@negative', '@smoke'] }, async ({ app, page }) => {
    await app.login.goto();
    await app.login.login(nonExistentEmail(), 'Dummy-only-Pw1!');

    await expect(app.login.loginError).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await expect(app.header.loggedInAs).toHaveCount(0);
  });

  test('[AE-03][P0] login with a wrong password for an existing account is rejected', { tag: ['@AE-03', '@P0', '@ui', '@auth', '@negative'] }, async ({ app, page, accounts }) => {
    const account = await accounts.create();
    await app.login.goto();
    await app.login.login(account.email, `${account.password}-wrong`);

    await expect(app.login.loginError).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await expect(app.header.loggedInAs).toHaveCount(0);
  });

  test('[AE-04][P1] registering with an already registered email is rejected', { tag: ['@AE-04', '@P1', '@ui', '@auth', '@negative'] }, async ({ app, accounts }) => {
    const existing = await accounts.create();
    await app.login.goto();
    await app.login.startSignup('Another Name', existing.email);

    await expect(app.login.signupError).toBeVisible();
    // The error is rendered at /signup (observed, assumptions-log V-44); the real check is that no account form opens.
    await expect(app.page.getByRole('heading', { name: 'Enter Account Information' })).toHaveCount(0);
    await expect(app.login.signupForm).toBeVisible();
  });
});
