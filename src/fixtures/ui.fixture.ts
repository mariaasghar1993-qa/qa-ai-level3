import { test as apiTest, expect } from './api.fixture';
import { App } from '../pages/App';

// Third-party ad and tracking hosts observed on every page (assumptions-log V-39). Blocking them for UI tests cuts page weight
// and removes ad scripts that rewrite product names. This is not an anti-bot bypass: it only stops requests to ad servers.
const AD_HOSTS = /(googlesyndication|doubleclick|googleads\.g|adtrafficquality|fundingchoicesmessages|pagead2)/;

interface UiFixtures {
  app: App;
}

export const test = apiTest.extend<UiFixtures>({
  page: async ({ page }, use) => {
    await page.route(AD_HOSTS, (route) => route.abort());
    await use(page);
  },
  app: async ({ page }, use) => {
    await use(new App(page));
  },
});

export { expect };
