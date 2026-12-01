import { test as base, expect } from '@playwright/test';
import { AutomationExerciseApi, type AccountPayload } from '../api/client';
import { logCleanup } from '../utils/cleanupLog';
import { buildAccount, type AccountOverrides } from '../utils/testData';

interface AccountManager {
  /** Creates a unique account through the API and registers it for cleanup. */
  create(overrides?: AccountOverrides): Promise<AccountPayload>;
  /** Builds a unique account WITHOUT creating it (for UI registration) and registers it so teardown still removes it. */
  prepare(overrides?: AccountOverrides): AccountPayload;
  /** Registers an account created some other way (for example through the UI) so teardown still removes it. */
  track(account: AccountPayload): void;
}

interface Fixtures {
  api: AutomationExerciseApi;
  accounts: AccountManager;
}

export const test = base.extend<Fixtures>({
  api: async ({ request }, use) => {
    await use(new AutomationExerciseApi(request));
  },

  accounts: async ({ api }, use, testInfo) => {
    const tracked: AccountPayload[] = [];
    await use({
      async create(overrides) {
        const account = buildAccount(testInfo.workerIndex, overrides);
        tracked.push(account);
        const response = await api.createAccount(account);
        expect(response.body, 'account creation').toEqual({ responseCode: 201, message: 'User created!' });
        return account;
      },
      prepare(overrides) {
        const account = buildAccount(testInfo.workerIndex, overrides);
        tracked.push(account);
        return account;
      },
      track(account) {
        tracked.push(account);
      },
    });

    // Teardown runs for passing and failing tests alike.
    const failures: string[] = [];
    for (const account of tracked.reverse()) {
      try {
        const response = await api.deleteAccount({ email: account.email, password: account.password });
        if (response.body.responseCode === 200) {
          logCleanup({ test: testInfo.title, email: account.email, status: 'DELETED' });
        } else if (response.body.responseCode === 404) {
          logCleanup({ test: testInfo.title, email: account.email, status: 'ALREADY_ABSENT' });
        } else {
          throw new Error(`unexpected response ${response.body.responseCode} ${response.body.message}`);
        }
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        logCleanup({ test: testInfo.title, email: account.email, status: 'FAILED', detail });
        failures.push(detail);
      }
    }
    if (failures.length > 0) {
      throw new Error(`Cleanup failed for ${failures.length} account(s): ${failures.join('; ')}`);
    }
  },
});

export { expect };
