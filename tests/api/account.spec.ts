import { test, expect } from '../../src/fixtures/api.fixture';
import { expectBusinessResponse } from '../../src/utils/apiAssertions';
import { nonExistentEmail } from '../../src/utils/testData';

test.describe('Account API', () => {
  test('[AE-22][P1] account lifecycle: create, read, update, delete', { tag: ['@AE-22', '@P1', '@api'] }, async ({ api, accounts }) => {
    const account = await accounts.create();

    await test.step('read returns the stored details', async () => {
      const { httpStatus, body } = await api.getUserDetail(account.email);
      expect(httpStatus).toBe(200);
      // The read endpoint renames some fields and does not return password or mobile number.
      expect(body.user).toMatchObject({
        name: account.name,
        email: account.email,
        title: account.title,
        birth_day: account.birth_date,
        birth_month: account.birth_month,
        birth_year: account.birth_year,
        first_name: account.firstname,
        last_name: account.lastname,
        company: account.company,
        address1: account.address1,
        address2: account.address2,
        country: account.country,
        state: account.state,
        city: account.city,
        zipcode: account.zipcode,
      });
    });

    const updated = { ...account, city: 'Ottawa', company: 'QA Practice Updated' };

    await test.step('update is reflected on read-back and leaves other fields unchanged', async () => {
      expectBusinessResponse(await api.updateAccount(updated), { responseCode: 200, message: 'User updated!' });
      const { body } = await api.getUserDetail(account.email);
      expect(body.user.city).toBe('Ottawa');
      expect(body.user.company).toBe('QA Practice Updated');
      expect(body.user.address1).toBe(account.address1);
    });

    await test.step('delete removes the account', async () => {
      expectBusinessResponse(await api.deleteAccount({ email: account.email, password: account.password }), {
        responseCode: 200,
        message: 'Account deleted!',
      });
      expectBusinessResponse(await api.getUserDetailMessage(account.email), {
        responseCode: 404,
        message: 'Account not found with this email, try another email!',
      });
    });
  });

  // The cases below are not in the published list; the behaviour was observed on 2026-11-20 (assumptions-log V-35 to V-38).
  test('[AE-22][P1] creating an account with an existing email is rejected', { tag: ['@AE-22', '@P1', '@api', '@negative'] }, async ({ api, accounts }) => {
    const account = await accounts.create();
    expectBusinessResponse(await api.createAccount(account), { responseCode: 400, message: 'Email already exists!' });
  });

  test('[AE-22][P1] deleting with a wrong password does not remove the account', { tag: ['@AE-22', '@P1', '@api', '@negative'] }, async ({ api, accounts }) => {
    const account = await accounts.create();
    expectBusinessResponse(await api.deleteAccount({ email: account.email, password: 'not-the-password' }), {
      responseCode: 404,
      message: 'Account not found!',
    });
    const { body } = await api.getUserDetail(account.email);
    expect(body.user.email, 'account still exists').toBe(account.email);
  });

  test('[AE-22][P1] reading an unknown email returns the documented not-found message', { tag: ['@AE-22', '@P1', '@api', '@negative'] }, async ({ api }) => {
    expectBusinessResponse(await api.getUserDetailMessage(nonExistentEmail()), {
      responseCode: 404,
      message: 'Account not found with this email, try another email!',
    });
  });
});
