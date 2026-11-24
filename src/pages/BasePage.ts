import { expect, test, type Locator, type Page } from '@playwright/test';

export abstract class BasePage {
  constructor(protected readonly page: Page) {}

  /**
   * Navigates and retries only when the site answers HTTP 503 "heavy load" (assumptions-log V-40).
   * Uses Playwright's retrying assertion (no fixed sleeps) and annotates every retry in the report.
   */
  async open(path: string): Promise<void> {
    let attempts = 0;
    await expect(async () => {
      attempts++;
      const response = await this.page.goto(path);
      if (response?.status() === 503) {
        test.info().annotations.push({ type: 'site-503-retry', description: `GET ${path} attempt ${attempts}` });
      }
      expect(response?.status(), `GET ${path}`).not.toBe(503);
    }).toPass({ intervals: [1_500, 3_000, 5_000], timeout: 25_000 });
  }

  protected heading(name: string | RegExp): Locator {
    return this.page.getByRole('heading', { name });
  }
}
