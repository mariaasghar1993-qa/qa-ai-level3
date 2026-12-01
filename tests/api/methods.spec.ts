import { test } from '../../src/fixtures/api.fixture';
import { expectBusinessResponse } from '../../src/utils/apiAssertions';

const unsupported = { responseCode: 405, message: 'This request method is not supported.' };

test.describe('API method validation', () => {
  test('[AE-23][P1] POST to productsList is not supported (API 2)', { tag: ['@AE-23', '@P1', '@api', '@negative'] }, async ({ api }) => {
    expectBusinessResponse(await api.callUnsupportedMethod('POST', '/productsList'), unsupported);
  });

  test('[AE-23][P1] PUT to brandsList is not supported (API 4)', { tag: ['@AE-23', '@P1', '@api', '@negative'] }, async ({ api }) => {
    expectBusinessResponse(await api.callUnsupportedMethod('PUT', '/brandsList'), unsupported);
  });

  // API 9 is not mapped to an AE id by the assignment; covered here as a supplement (assumptions-log C-02).
  test('[AE-23][P1] DELETE to verifyLogin is not supported (API 9)', { tag: ['@AE-23', '@P1', '@api', '@negative'] }, async ({ api }) => {
    expectBusinessResponse(await api.callUnsupportedMethod('DELETE', '/verifyLogin'), unsupported);
  });
});
