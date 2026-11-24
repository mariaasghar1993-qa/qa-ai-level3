import { test, expect } from '../../src/fixtures/api.fixture';
import { expectBusinessResponse } from '../../src/utils/apiAssertions';
import { nonExistentEmail } from '../../src/utils/testData';

test.describe('Login verification API', () => {
  test('[AE-05][P1] verifyLogin accepts valid credentials of a provisioned account', { tag: ['@AE-05', '@P1', '@api'] }, async ({ api, accounts }) => {
    const account = await accounts.create();
    const response = await api.verifyLogin({ email: account.email, password: account.password });
    expectBusinessResponse(response, { responseCode: 200, message: 'User exists!' });
  });

  test('[AE-05][P1] verifyLogin without email is a documented 400', { tag: ['@AE-05', '@P1', '@api', '@negative'] }, async ({ api }) => {
    const response = await api.verifyLogin({ password: 'Dummy-only-Pw1!' });
    expectBusinessResponse(response, {
      responseCode: 400,
      message: 'Bad request, email or password parameter is missing in POST request.',
    });
  });

  test('[AE-03][P0] verifyLogin with an unknown user is a documented 404', { tag: ['@AE-03', '@AE-05', '@P0', '@api', '@negative', '@smoke'] }, async ({ api }) => {
    const response = await api.verifyLogin({ email: nonExistentEmail(), password: 'Dummy-only-Pw1!' });
    expectBusinessResponse(response, { responseCode: 404, message: 'User not found!' });
  });

  // Not in the published API list; behaviour observed on 2026-11-20 and recorded in docs/assumptions-log.md (V-36).
  test('[AE-05][P1] verifyLogin with a wrong password for an existing account is rejected', { tag: ['@AE-05', '@P1', '@api', '@negative'] }, async ({ api, accounts }) => {
    const account = await accounts.create();
    const response = await api.verifyLogin({ email: account.email, password: `${account.password}-wrong` });
    expectBusinessResponse(response, { responseCode: 404, message: 'User not found!' });
  });
});
