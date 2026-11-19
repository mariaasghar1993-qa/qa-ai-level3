# Assumptions and Observations Log

System under test: https://automationexercise.com (third-party public practice site)
Source of truth: *AI Level-3 Quality Engineering – Playwright + Agentic RCA Project*, v1.0, issued 18 Nov 2026.
Discovery date: 2026-11-19. Method for every "Verified" item: read-only HTTP GET, plus the documented non-mutating API method-validation requests listed below. No form was submitted, no account was created, no cart action or purchase was performed.

Legend: **Verified** = directly observed on the date above. **Assumption** = not yet observed; must be confirmed before a test depends on it. **Contradiction** = site documentation and observation disagree.

## 1. Verified observations

### 1.1 Reference resources

| ID | Observation | How verified |
|---|---|---|
| V-01 | `/test_cases` publishes 26 UI cases (TC 1–26). | Page read |
| V-02 | `/api_list` publishes 14 API cases (API 1–14). | Page read |
| V-03 | Site is served behind Cloudflare (`Server: cloudflare`, `CF-RAY` header). Anti-bot controls may exist; we must not bypass them and must keep traffic low. | Response headers |

### 1.2 API behaviour (non-mutating requests only)

| ID | Request | Observed HTTP status | Observed body |
|---|---|---|---|
| V-04 | `GET /api/productsList` | 200 | `{"responseCode":200,"products":[...]}` — 34 products |
| V-05 | `POST /api/productsList` | 200 | `{"responseCode":405,"message":"This request method is not supported."}` |
| V-06 | `GET /api/brandsList` | 200 | `{"responseCode":200,"brands":[{id,brand}...]}` — 34 entries |
| V-07 | `PUT /api/brandsList` | 200 | `{"responseCode":405,"message":"This request method is not supported."}` |
| V-08 | `POST /api/searchProduct` with `search_product=top` | 200 | `{"responseCode":200,"products":[...]}` — 14 products |
| V-09 | `POST /api/searchProduct` with `search_product=tshirt` | 200 | `responseCode` 200 — 6 products |
| V-10 | `POST /api/searchProduct` with `search_product=zzzzqqqq` (no match) | 200 | `responseCode` 200 — empty product list |
| V-11 | `POST /api/searchProduct` without the parameter | 200 | `{"responseCode":400,"message":"Bad request, search_product parameter is missing in POST request."}` |
| V-12 | `POST /api/verifyLogin` with `password` only | 200 | `{"responseCode":400,"message":"Bad request, email or password parameter is missing in POST request."}` |
| V-13 | `DELETE /api/verifyLogin` | 200 | `{"responseCode":405,"message":"This request method is not supported."}` |
| V-14 | `POST /api/verifyLogin` with a non-existent dummy user | 200 | `{"responseCode":404,"message":"User not found!"}` |
| V-15 | `GET /api/getUserDetailByEmail?email=<non-existent>` | 200 | `{"responseCode":404,"message":"Account not found with this email, try another email!"}` |

**Key consequence (V-04 to V-15): the real HTTP status is always 200. The documented "Response Code" lives in the JSON `responseCode` field.** Every API assertion must check both the HTTP status (200) and the body `responseCode`/`message`. The `Content-Type` header is `text/html; charset=utf-8` even though the body is JSON, so the client must parse the body text and not trust the header.

### 1.3 Catalogue data

| ID | Observation |
|---|---|
| V-16 | Product response shape: `{id, name, price:"Rs. 500", brand, category:{usertype:{usertype}, category}}`. Price is a string with an `Rs. ` prefix and needs parsing. |
| V-17 | 34 products in the API and 34 product cards on `/products` (UI = API). Product IDs are non-contiguous (for example 8 is followed by 11). Product names are unique in the current data. |
| V-18 | Brand counts in the API match the sidebar: Polo 6, H&M 5, Madame 5, Mast & Harbour 3, Babyhug 4, Allen Solly Junior 3, Kookie Kids 3, Biba 5 (total 34). |
| V-19 | `brandsList` entries repeat brand names, and their `id` values equal product IDs. It is effectively a product→brand mapping, not a list of unique brands. |
| V-20 | API category counts: Women>Tops 6, Men>Tshirts 6, Women>Dress 3, Kids>Tops & Shirts 7, Kids>Dress 6, Men>Jeans 3, Women>Saree 3. |
| V-21 | Category link IDs: 1 Women>Dress, 2 Women>Tops, 7 Women>Saree, 3 Men>Tshirts, 6 Men>Jeans, 4 Kids>Dress, 5 Kids>Tops & Shirts. Brand pages use `/brand_products/<name>`. |
| V-22 | Search term `top` returns 14 cards in the UI and 14 in the API; `tshirt` returns 6 in both; `zzzzqqqq` returns 0 in both. |

### 1.4 UI structure and selectors

| ID | Observation |
|---|---|
| V-23 | Search is reachable by URL: `GET /products?search=<term>` renders heading "Searched Products". An empty `search=` value renders "All Products" with 34 cards. The search button is `type="button"` with `id="submit_search"`, input `id="search_product"`. Whether the UI button with an empty input behaves the same way is not yet observed. |
| V-24 | Login page (`/login`) has `data-qa` attributes: `login-email`, `login-password`, `login-button`, `signup-name`, `signup-email`, `signup-button`. Fields are `required`. |
| V-25 | Product details page: `input#quantity` is `type="number"`, default `1`, `min="1"`, with no `max` attribute. Shows Category, Availability, Condition, Brand. Review fields use ids `name`, `email`, `review`, `button-review`. |
| V-26 | Contact page: `data-qa` values `name`, `email`, `subject`, `message`, `submit-button`; file input is `name="upload_file"` (no `data-qa`). Only `email` is marked `required` in the HTML. |
| V-27 | Payment page (`/payment`) fields: `data-qa` values `name-on-card`, `card-number`, `cvc`, `expiry-month`, `expiry-year`, `pay-button`. All are `required`. |
| V-28 | Checkout page contains headings "Your delivery address", "Your billing address", "Review Your Order", a comment `textarea` (`name="message"`) and a "Place Order" link to `/payment`. |
| V-29 | Subscription: `input#susbscribe_email` (the id is misspelled on the site) and `button#subscribe`, present on every page seen. |
| V-30 | Empty cart text for a guest: "Cart is empty! Click here to buy products." |
| V-31 | Heading text on listing pages: category "Women - Dress Products", brand "Brand - Polo Products". |
| V-32 | `/checkout` and `/payment` return HTTP 200 for a guest and show empty or zero-total content ("Rs. 0"). Whether an order can be submitted in that state was **not tested** (it would be a state-changing action). |
| V-33 | Success messages exist in the raw page HTML before any action, for example "Your order has been placed successfully!" on `/payment`, "Thank you for your review." on product details, and "You have been successfully subscribed!" on every page. Their visibility state was not rendered in a browser. **Design rule: assert visibility of the specific element, never text present in the DOM.** |

### 1.5 Contradictions in published material

| ID | Contradiction | Our decision |
|---|---|---|
| C-01 | TC 18 clicks Women > "Dress" but expects the heading "WOMEN - TOPS PRODUCTS". | Our oracle: the heading must match the sub-category actually clicked. |
| C-02 | The assignment lists the scenario source for AE-05 as API 7, 8 and 10, but API 9 (DELETE `verifyLogin`, 405) is not mapped to any ID. | Cover API 9 as a supplementary assertion under AE-23. |
| C-03 | The assignment text says "AE22 and AE-23" (missing hyphen). | Treated as typo; IDs are AE-22 and AE-23. |
| C-04 | The assignment is a four-week plan; the available time is about two weeks. | Confirmed by the candidate on 2026-11-19. The plan is compressed (see `test-strategy.md` section 10). |

## 2. Assumptions to verify (do not rely on them yet)

| ID | Assumption | Why it matters | How/when to verify |
|---|---|---|---|
| A-01 | Account-information form fields and labels match published TC 1 (title, name, email, password, date of birth, newsletter and offers checkboxes, first/last name, company, address 1/2, country, state, city, zipcode, mobile). Not observable without submitting signup. | Registration and address fixtures. | First implementation spike (approved account creation, disposable data). |
| A-02 | `POST /api/createAccount` returns `responseCode` 201 "User created!"; `DELETE /api/deleteAccount` returns 200 "Account deleted!"; `PUT /api/updateAccount` returns 200 "User updated!"; `GET /api/getUserDetailByEmail` returns the stored details on success. Not probed because they change data. | AE-22, fixtures, cleanup. | Implementation spike with a unique disposable user. |
| A-03 | `verifyLogin` with valid details returns `responseCode` 200 "User exists!" (API 7). Needs an existing account. | AE-05. | After A-02. |
| A-04 | Delivery and billing address blocks on `/checkout` show registration data in a field-by-field readable structure. Not visible as a guest. | AE-16 assertions. | Implementation spike. |
| A-05 | Registering at checkout (TC 14) returns the user to the cart/checkout and keeps cart items. | Flagship journey. | Implementation spike. |
| A-06 | Guest cart contents survive login (TC 20). | AE-14. | Implementation spike. |
| A-07 | Quantity above 4 (for example 10 or 99) is accepted and totals are quantity × unit price. Quantity 0, negative or non-numeric is *not* officially supported, so no behaviour is asserted for those values. | AE-12 boundary. | Observe once, document, then decide the oracle. |
| A-08 | Invoice download is a file download event (type and content unknown, possibly text). | AE-17. | Implementation spike. |
| A-09 | Ads or overlay iframes can intercept clicks on some pages. Reported by the community but **not observed** here. | Locator and click reliability. | Observe during UI build; never use blanket force clicks. |
| A-10 | Search UI with an empty input behaves like the empty-parameter URL (V-23). | AE-08. | Browser check during implementation. |
| A-11 | Contact form accepts a missing name/subject/message (only `email` is HTML-required). Outcome unknown. | AE-19 edge case. | Observe, then document oracle. |
| A-12 | `example.com` or `example.invalid` style email domains are accepted by signup. (`example.invalid` was accepted by the API login check, which proves nothing about signup.) | Unique-user generation. | Spike with the first disposable account. |
| A-13 | Product price and stock data stay stable between runs and during the daily 05:00 PKT run. | Flaky/false failures, RCA category `THIRD_PARTY_DEPENDENCY`. | Read prices live at test start, never hardcode them. |
| A-14 | Two workers do not trigger rate limiting or Cloudflare challenges. | Repeatability gate. | Start with 1–2 workers; record any challenge as evidence. |
| A-15 | The scheduled run sits in an acceptable time window for the site (00:00 UTC). | CI evidence. | First scheduled run. |

## 3. Intended oracles for boundary cases (where the site gives no official rule)

| Case | Oracle we will use |
|---|---|
| Zero-result search | UI shows heading "Searched Products" and zero product cards; API returns `responseCode` 200 with an empty list (V-10, V-22). |
| Empty search term | Observed via URL: heading "All Products" (V-23). The UI-button behaviour is confirmed under A-10 before asserting. |
| Missing API search parameter | HTTP 200 plus body `responseCode` 400 plus the documented message (V-11). |
| Unusual accepted quantity | Only assert quantity × unit price for the value we observe the site accepting. No assertion for 0, negative or non-numeric (A-07). |
| Contact form with missing optional fields | Document what the site does (A-11); assert the observed behaviour only if it is stable and sensible. |

## 4. Change control

Any new observation or contradiction is added here with the date and method. An assumption is only moved to "Verified" with evidence (response, screenshot or trace). Test expectations must reference the observation ID, for example `V-11`, in their traceability row.
