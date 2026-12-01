import { expect, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export class ContactPage extends BasePage {
  readonly successMessage = this.page.locator('.status.alert.alert-success');
  readonly emailInput = this.page.getByTestId('email');

  async goto(): Promise<void> {
    await this.open('/contact_us');
    await expect(this.heading('Get In Touch')).toBeVisible();
  }

  async fill(form: { name: string; email: string; subject: string; message: string }): Promise<void> {
    await this.page.getByTestId('name').fill(form.name);
    await this.emailInput.fill(form.email);
    await this.page.getByTestId('subject').fill(form.subject);
    await this.page.getByTestId('message').fill(form.message);
  }

  async attach(file: { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
    await this.page.locator('input[name="upload_file"]').setInputFiles(file);
  }

  /** Submits and accepts the confirm dialog; returns the dialog text so the test can assert it. */
  async submitAndAcceptDialog(): Promise<string> {
    const dialogPromise = this.page.waitForEvent('dialog');
    // The click does not return until the dialog is handled, so it is awaited last.
    const clickPromise = this.page.getByTestId('submit-button').click();
    const dialog = await dialogPromise;
    const message = dialog.message();
    await dialog.accept();
    await clickPromise;
    return message;
  }
}

/** Footer subscription box, present on every page. */
export class Subscription {
  readonly success: ReturnType<Page['locator']>;

  constructor(private readonly page: Page) {
    this.success = page.locator('#success-subscribe');
  }

  async subscribe(email: string): Promise<void> {
    await this.page.getByPlaceholder('Your email address').fill(email);
    await this.page.locator('#subscribe').click();
  }

  async expectSuccess(): Promise<void> {
    await expect(this.success).toBeVisible();
    await expect(this.success).toHaveText(/You have been successfully subscribed!/);
  }
}
