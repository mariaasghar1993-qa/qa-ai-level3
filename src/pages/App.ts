import type { Page } from '@playwright/test';
import { ContactPage, Subscription } from './AncillaryPages';
import { DeleteAccountPage, Header, LoginPage, SignupFormPage } from './AuthPages';
import { BasePage } from './BasePage';
import { CartModal, CartPage, ProductDetailsPage } from './CartPages';
import { CheckoutPage, OrderConfirmationPage, PaymentPage } from './CheckoutPages';
import { ProductsPage } from './ProductsPage';

/** Plain navigation with the shared 503-aware retry. */
class Navigator extends BasePage {
  go(path: string): Promise<void> {
    return this.open(path);
  }
}

/** One place to reach every page object from a test. */
export class App {
  private readonly navigator: Navigator;
  readonly header: Header;
  readonly login: LoginPage;
  readonly signup: SignupFormPage;
  readonly deleteAccount: DeleteAccountPage;
  readonly products: ProductsPage;
  readonly details: ProductDetailsPage;
  readonly cartModal: CartModal;
  readonly cart: CartPage;
  readonly checkout: CheckoutPage;
  readonly payment: PaymentPage;
  readonly confirmation: OrderConfirmationPage;
  readonly contact: ContactPage;
  readonly subscription: Subscription;

  constructor(readonly page: Page) {
    this.navigator = new Navigator(page);
    this.header = new Header(page);
    this.login = new LoginPage(page);
    this.signup = new SignupFormPage(page);
    this.deleteAccount = new DeleteAccountPage(page);
    this.products = new ProductsPage(page);
    this.details = new ProductDetailsPage(page);
    this.cartModal = new CartModal(page);
    this.cart = new CartPage(page);
    this.checkout = new CheckoutPage(page);
    this.payment = new PaymentPage(page);
    this.confirmation = new OrderConfirmationPage(page);
    this.contact = new ContactPage(page);
    this.subscription = new Subscription(page);
  }

  /** Opens a path (default: home page). */
  open(path = '/'): Promise<void> {
    return this.navigator.go(path);
  }
}
