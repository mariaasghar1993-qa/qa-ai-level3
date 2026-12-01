import { expect, type Locator } from '@playwright/test';
import { BasePage } from './BasePage';

export type AddressKind = 'delivery' | 'billing';

export class CheckoutPage extends BasePage {
  private readonly orderRows = this.page.locator('#cart_info tbody tr');
  readonly comment = this.page.locator('textarea[name="message"]');
  readonly totalAmount = this.orderRows.last().locator('.cart_total_price');

  /** Each rendered line is a <li> inside the address box (observed structure, assumptions-log V-47). */
  addressFields(kind: AddressKind) {
    const box = this.page.locator(kind === 'delivery' ? '#address_delivery' : '#address_invoice');
    return {
      title: box.locator('h3'),
      fullName: box.locator('.address_firstname'),
      company: box.locator('.address_address1').nth(0),
      address1: box.locator('.address_address1').nth(1),
      address2: box.locator('.address_address1').nth(2),
      cityStateZip: box.locator('.address_city'),
      country: box.locator('.address_country_name'),
      phone: box.locator('.address_phone'),
    };
  }

  /** Order line for a product, located by its visible name (checkout rows have no stable ids). */
  orderLine(name: string): Locator {
    return this.orderRows.filter({ has: this.page.getByRole('link', { name, exact: true }) });
  }

  async expectOpen(): Promise<void> {
    await expect(this.page).toHaveURL(/\/checkout$/);
    await expect(this.heading('Address Details')).toBeVisible();
    await expect(this.heading('Review Your Order')).toBeVisible();
  }

  async placeOrder(comment: string): Promise<void> {
    await this.comment.fill(comment);
    await this.page.getByRole('link', { name: 'Place Order' }).click();
  }
}

export interface PaymentDetails {
  nameOnCard: string;
  cardNumber: string;
  cvc: string;
  expiryMonth: string;
  expiryYear: string;
}

export class PaymentPage extends BasePage {
  async expectOpen(): Promise<void> {
    await expect(this.page).toHaveURL(/\/payment$/);
    await expect(this.heading('Payment')).toBeVisible();
  }

  async payWith(details: PaymentDetails): Promise<void> {
    await this.page.getByTestId('name-on-card').fill(details.nameOnCard);
    await this.page.getByTestId('card-number').fill(details.cardNumber);
    await this.page.getByTestId('cvc').fill(details.cvc);
    await this.page.getByTestId('expiry-month').fill(details.expiryMonth);
    await this.page.getByTestId('expiry-year').fill(details.expiryYear);
    await this.page.getByTestId('pay-button').click();
  }
}

export class OrderConfirmationPage extends BasePage {
  readonly title = this.page.getByTestId('order-placed');
  readonly message = this.page.getByText('Congratulations! Your order has been confirmed!');
  readonly downloadInvoiceLink = this.page.getByRole('link', { name: 'Download Invoice' });

  /** The confirmation page URL ends with the order total (observed, assumptions-log V-45). */
  async expectPlaced(): Promise<void> {
    await expect(this.page).toHaveURL(/\/payment_done\/\d+$/);
    await expect(this.title).toHaveText(/Order Placed!/i);
    await expect(this.message).toBeVisible();
  }

  async downloadInvoice() {
    const [download] = await Promise.all([this.page.waitForEvent('download'), this.downloadInvoiceLink.click()]);
    return download;
  }
}
