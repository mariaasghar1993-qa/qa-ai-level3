import { expect, type Locator, type Page } from '@playwright/test';
import { parsePrice } from '../utils/apiAssertions';
import { BasePage } from './BasePage';

/** "Added! Your product has been added to cart." dialog, shown after every add-to-cart. */
export class CartModal {
  private readonly modal: Locator;

  constructor(private readonly page: Page) {
    this.modal = page.locator('#cartModal');
  }

  async expectVisible(): Promise<void> {
    await expect(this.modal).toBeVisible();
    await expect(this.modal.getByText('Your product has been added to cart.')).toBeVisible();
  }

  async continueShopping(): Promise<void> {
    await this.modal.getByRole('button', { name: 'Continue Shopping' }).click();
    await expect(this.modal).toBeHidden();
  }

  async viewCart(): Promise<void> {
    await this.modal.getByRole('link', { name: 'View Cart' }).click();
    await expect(this.page).toHaveURL(/\/view_cart$/);
  }
}

export class ProductDetailsPage extends BasePage {
  private readonly info = this.page.locator('.product-information');
  readonly name = this.info.getByRole('heading');
  readonly price = this.info.locator('span > span');
  readonly quantity = this.page.locator('#quantity');

  async goto(productId: number): Promise<void> {
    await this.open(`/product_details/${productId}`);
    await expect(this.name).toBeVisible();
  }

  detail(label: 'Category' | 'Availability' | 'Condition' | 'Brand'): Locator {
    return this.info.locator('p', { hasText: `${label}:` });
  }

  async readUnitPrice(): Promise<number> {
    return parsePrice((await this.price.innerText()).trim());
  }

  async addToCart(quantity: number): Promise<void> {
    await this.page.waitForLoadState('load');
    await this.quantity.fill(String(quantity));
    await this.page.getByRole('button', { name: 'Add to cart' }).click();
    await expect(this.page.locator('#cartModal')).toBeVisible();
  }

  async submitReview(review: { name: string; email: string; text: string }): Promise<void> {
    await expect(this.page.getByRole('link', { name: 'Write Your Review' })).toBeVisible();
    await this.page.locator('#name').fill(review.name);
    await this.page.locator('#email').fill(review.email);
    await this.page.getByPlaceholder('Add Review Here!').fill(review.text);
    await this.page.locator('#button-review').click();
  }

  readonly reviewSuccess = this.page.locator('#review-section .alert-success');
}

export interface CartLine {
  id: number;
  name: string;
  unitPrice: number;
  quantity: number;
}

export class CartPage extends BasePage {
  private readonly table = this.page.locator('#cart_info_table');
  readonly emptyMessage = this.page.locator('#empty_cart');
  readonly rows = this.table.locator('tbody tr');

  async goto(): Promise<void> {
    await this.open('/view_cart');
  }

  row(productId: number): Locator {
    return this.page.locator(`#product-${productId}`);
  }

  /** Asserts name, unit price, quantity and the calculated line total (unit price × quantity) of one row. */
  async expectLine(line: CartLine): Promise<void> {
    const row = this.row(line.id);
    await expect(row.locator('.cart_description h4 a')).toHaveText(line.name);
    await expect(row.locator('.cart_price p')).toHaveText(`Rs. ${line.unitPrice}`);
    await expect(row.locator('.cart_quantity button')).toHaveText(String(line.quantity));
    await expect(row.locator('.cart_total_price')).toHaveText(`Rs. ${line.unitPrice * line.quantity}`);
  }

  async remove(productId: number): Promise<void> {
    // The delete handler is attached by the page's scripts; an earlier click on this href-less link does nothing.
    await this.page.waitForLoadState('load');
    await this.row(productId).locator('a.cart_quantity_delete').click();
    await expect(this.row(productId)).toHaveCount(0);
  }

  async proceedToCheckout(): Promise<void> {
    // The link has no href: a script decides between the guest dialog and the checkout page.
    await this.page.waitForLoadState('load');
    await this.page.locator('a.check_out', { hasText: 'Proceed To Checkout' }).click();
  }

  /** Guest checkout shows a dialog with a "Register / Login" link. */
  async chooseRegisterLoginInCheckoutDialog(): Promise<void> {
    const dialog = this.page.locator('#checkoutModal');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('link', { name: 'Register / Login' }).click();
    await expect(this.page).toHaveURL(/\/login$/);
  }
}
