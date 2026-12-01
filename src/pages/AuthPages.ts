import { expect, type Locator, type Page } from '@playwright/test';
import type { AccountPayload } from '../api/client';
import { BasePage } from './BasePage';

/** Top navigation, shown on every page. */
export class Header {
  private readonly nav: Locator;
  readonly loggedInAs: Locator;
  readonly logoutLink: Locator;
  readonly deleteAccountLink: Locator;

  constructor(private readonly page: Page) {
    // The navbar has no landmark role or test id, so it is located by its stable class (documented exception).
    this.nav = page.locator('ul.navbar-nav');
    this.loggedInAs = this.nav.locator('a', { hasText: 'Logged in as' });
    this.logoutLink = this.nav.getByRole('link', { name: 'Logout' });
    this.deleteAccountLink = this.nav.getByRole('link', { name: 'Delete Account' });
  }

  async goToProducts(): Promise<void> {
    await this.nav.getByRole('link', { name: 'Products' }).click();
    await expect(this.page).toHaveURL(/\/products$/);
  }

  async goToCart(): Promise<void> {
    await this.nav.getByRole('link', { name: 'Cart' }).click();
    await expect(this.page).toHaveURL(/\/view_cart$/);
  }

  async goToSignupLogin(): Promise<void> {
    await this.nav.getByRole('link', { name: 'Signup / Login' }).click();
    await expect(this.page).toHaveURL(/\/login$/);
  }

  async expectLoggedInAs(name: string): Promise<void> {
    await expect(this.loggedInAs).toContainText(name);
  }
}

export class LoginPage extends BasePage {
  readonly loginForm = this.page.locator('.login-form');
  readonly signupForm = this.page.locator('.signup-form');
  readonly loginError = this.page.getByText('Your email or password is incorrect!');
  readonly signupError = this.page.getByText('Email Address already exist!');
  readonly signupNameInput = this.page.getByTestId('signup-name');

  async goto(): Promise<void> {
    await this.open('/login');
    await expect(this.heading('Login to your account')).toBeVisible();
    await expect(this.heading('New User Signup!')).toBeVisible();
  }

  async login(email: string, password: string): Promise<void> {
    await this.page.getByTestId('login-email').fill(email);
    await this.page.getByTestId('login-password').fill(password);
    await this.page.getByTestId('login-button').click();
  }

  async startSignup(name: string, email: string): Promise<void> {
    await this.signupNameInput.fill(name);
    await this.page.getByTestId('signup-email').fill(email);
    await this.page.getByTestId('signup-button').click();
  }

  async expectLoginFormVisible(): Promise<void> {
    await expect(this.page).toHaveURL(/\/login$/);
    await expect(this.page.getByTestId('login-email')).toBeVisible();
  }
}

/** "Enter account information" form shown after the first signup step. */
export class SignupFormPage extends BasePage {
  async expectOpenFor(account: AccountPayload): Promise<void> {
    await expect(this.page).toHaveURL(/\/signup$/);
    await expect(this.heading('Enter Account Information')).toBeVisible();
    // The name and email typed in step one are carried over.
    await expect(this.page.getByTestId('name')).toHaveValue(account.name);
    await expect(this.page.getByTestId('email')).toHaveValue(account.email);
  }

  async fillAndSubmit(account: AccountPayload): Promise<void> {
    await this.page.getByRole('radio', { name: `${account.title}.` }).check();
    await this.page.getByTestId('password').fill(account.password);
    await this.page.getByTestId('days').selectOption(String(Number(account.birth_date)));
    await this.page.getByTestId('months').selectOption(account.birth_month);
    await this.page.getByTestId('years').selectOption(account.birth_year);
    await this.page.getByRole('checkbox', { name: 'Sign up for our newsletter!' }).check();
    await this.page.getByTestId('first_name').fill(account.firstname);
    await this.page.getByTestId('last_name').fill(account.lastname);
    await this.page.getByTestId('company').fill(account.company);
    await this.page.getByTestId('address').fill(account.address1);
    await this.page.getByTestId('address2').fill(account.address2);
    await this.page.getByTestId('country').selectOption(account.country);
    await this.page.getByTestId('state').fill(account.state);
    await this.page.getByTestId('city').fill(account.city);
    await this.page.getByTestId('zipcode').fill(account.zipcode);
    await this.page.getByTestId('mobile_number').fill(account.mobile_number);
    await this.page.getByTestId('create-account').click();
  }

  async expectAccountCreatedAndContinue(): Promise<void> {
    await expect(this.page.getByTestId('account-created')).toHaveText(/Account Created!/i);
    await this.page.getByTestId('continue-button').click();
  }
}

export class DeleteAccountPage extends BasePage {
  /** Clicks "Delete Account" in the header and confirms the success heading. */
  async deleteViaHeader(header: Header): Promise<void> {
    await header.deleteAccountLink.click();
    await expect(this.page).toHaveURL(/\/delete_account$/);
    await expect(this.page.getByTestId('account-deleted')).toHaveText(/Account Deleted!/i);
    await this.page.getByTestId('continue-button').click();
  }
}
