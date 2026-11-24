import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export interface CatalogueCard {
  name: string;
  price: string;
}

// Sub-category link ids observed 2026-11-19 (assumptions-log V-21).
export const CATEGORY_IDS = {
  women: { dress: 1, tops: 2, saree: 7 },
  men: { tshirts: 3, jeans: 6 },
  kids: { dress: 4, topsAndShirts: 5 },
} as const;

export class ProductsPage extends BasePage {
  // The site exposes no roles or data-qa for these containers, so they are located by stable class names (documented exception).
  private readonly cardInfo: Locator;
  private readonly brandLinks: Locator;
  readonly listHeading: Locator;
  readonly searchInput: Locator;

  constructor(page: Page) {
    super(page);
    this.cardInfo = page.locator('.features_items .productinfo');
    this.brandLinks = page.locator('.brands-name').getByRole('link');
    this.listHeading = page.locator('.features_items h2.title');
    this.searchInput = page.getByPlaceholder('Search Product');
  }

  async goto(): Promise<void> {
    await this.open('/products');
    await expect(this.page.getByRole('heading', { name: 'All Products' })).toBeVisible();
  }

  /** Waits until the expected number of cards is rendered, then returns name and price of every card. */
  async cards(expectedCount: number): Promise<CatalogueCard[]> {
    await expect(this.cardInfo).toHaveCount(expectedCount);
    return this.readCards();
  }

  /** Reads the cards currently rendered. Callers must first wait for the list to settle (heading or count assertion). */
  async readCards(): Promise<CatalogueCard[]> {
    // Google ad scripts inject tooltip divs and wrap words in a.google-anno links inside product names
    // (observed 2026-11-20, assumptions-log V-39). Read the site's own text only.
    const names = await this.cardInfo.locator('p').evaluateAll((nodes) =>
      nodes.map((node) => {
        const clone = node.cloneNode(true) as HTMLElement;
        clone.querySelectorAll('.google-anno-skip').forEach((el) => el.remove());
        clone.querySelectorAll('a.google-anno').forEach((a) => a.replaceWith(a.querySelector('.google-anno-t')?.textContent ?? ''));
        return (clone.textContent ?? '').replace(/[\s\u00a0]+/g, ' ').trim();
      }),
    );
    const prices = await this.cardInfo.locator('h2').allTextContents();
    return names.map((name, i) => ({ name: name.trim(), price: (prices[i] ?? '').trim() }));
  }

  cardLocator(): Locator {
    return this.cardInfo;
  }

  /** Reads sidebar entries such as "(6)Polo" into a brand → count map. */
  async brandCounts(): Promise<Record<string, number>> {
    const labels = await this.brandLinks.allTextContents();
    const counts: Record<string, number> = {};
    for (const label of labels) {
      const match = /^\s*\((\d+)\)\s*(.+?)\s*$/.exec(label);
      if (!match) throw new Error(`Unexpected brand label: "${label}"`);
      counts[match[2] as string] = Number(match[1]);
    }
    return counts;
  }

  /** Types into the search box and submits with the search button. */
  async search(term: string): Promise<void> {
    await this.searchInput.fill(term);
    await this.page.locator('#submit_search').click();
    await expect(this.page).toHaveURL(/\/products\?search=/);
  }

  async expectSearchResultsHeading(): Promise<void> {
    await expect(this.listHeading).toHaveText(/^Searched Products$/i);
  }

  async openCategory(group: 'women' | 'men' | 'kids', categoryId: number): Promise<void> {
    const groupName = group.charAt(0).toUpperCase() + group.slice(1);
    // The accordion is wired by a script at the end of the page; clicking before it has run only scrolls to the anchor.
    await this.page.waitForLoadState('load');
    // Accordion panels are anchors whose href is the panel id; the sub-category link is revealed on expand.
    await this.page.locator(`#accordian a[href="#${groupName}"]`).click();
    await this.page.locator(`#accordian a[href="/category_products/${categoryId}"]`).click();
    await expect(this.page).toHaveURL(new RegExp(`/category_products/${categoryId}$`));
  }

  async openBrand(brand: string): Promise<void> {
    await this.page.locator(`.brands-name a[href="/brand_products/${brand}"]`).click();
    await expect(this.page).toHaveURL(/\/brand_products\//);
  }

  addToCartButton(productId: number): Locator {
    return this.cardInfo.locator(`a.add-to-cart[data-product-id="${productId}"]`);
  }

  viewProductLink(productId: number): Locator {
    return this.page.locator(`.features_items a[href="/product_details/${productId}"]`);
  }

  /** Adds from the listing and returns once the confirmation modal is visible. */
  async addToCart(productId: number): Promise<void> {
    // Add-to-cart is a script-driven link; before the page has loaded the click is silently lost (assumptions-log V-48).
    await this.page.waitForLoadState('load');
    await this.addToCartButton(productId).click();
    await expect(this.page.locator('#cartModal')).toBeVisible();
  }
}
