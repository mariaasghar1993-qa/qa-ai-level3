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

### 1.6 Observations added 2026-11-20 (Phase 1)

| ID | Observation | How verified |
|---|---|---|
| V-34 | A-02 confirmed: `POST /api/createAccount` → body 201 "User created!"; `DELETE /api/deleteAccount` → 200 "Account deleted!"; `PUT /api/updateAccount` → 200 "User updated!"; `GET /api/getUserDetailByEmail` → 200 with user object. HTTP status was 200 in all of these. | Disposable account spike, then automated in tests/api/account.spec.ts |
| V-35 | `getUserDetailByEmail` returns `birth_day` (not `birth_date`) and `first_name`/`last_name`; it does **not** return password or mobile number. After `updateAccount` the change is visible on read. | Spike + test |
| V-36 | `verifyLogin` with valid email and **wrong password** → body 404 "User not found!". Valid credentials → 200 "User exists!" (A-03 confirmed). | Test |
| V-37 | Duplicate `createAccount` → body 400 "Email already exists!". | Spike + test |
| V-38 | `deleteAccount` or `updateAccount` with a wrong password → body 404 "Account not found!"; a second delete of a deleted account gives the same. After delete, `getUserDetailByEmail` → 404 "Account not found with this email, try another email!". | Spike + test |
| V-39 | **Third-party DOM mutation (A-09 partly confirmed).** In Chromium, Google ad scripts inject `div.google-anno-skip` tooltips and `a.google-anno` word links inside product-name `<p>` elements, so raw `textContent` differs from the data (for example "…PinkBrowse Clothing"). The raw HTML from the server is clean. The page loads 8 iframes and ad hosts (googlesyndication, doubleclick). | Browser DOM inspection; first AE-24 run failed on it. Page object now strips injected nodes. |
| V-40 | **The site intermittently returns HTTP 503 with an HTML body "This website is under heavy load (queue full)"** for API requests, including `deleteAccount`. Evidence with the status captured: 2 of 3 consecutive API-project runs before retry handling existed (on `getUserDetailByEmail`, `productsList` and `deleteAccount`), and 1 absorbed by the client retry during the Phase 1 closure run (a `getUserDetailByEmail` GET inside an AE-22 test). Two other earlier failures are **unattributed**: an AE-24 run failing at `page.goto` (error text not captured) and an AE-24 run failing with "body is not valid JSON" (the HTTP status was not yet captured then). Two cleanup deletions failed with 503 before retry handling existed, so up to two disposable accounts created that day may remain on the site (see section 5 of this log). | Run output; closure run JSON annotation `site-503-retry` |
| V-41 | `PUT /api/updateAccount` without `email` returned a real **HTTP 405** with body 400 "Bad request, email parameter is missing in PUT request.". This is the only case seen where HTTP status was not 200; undocumented, so not asserted. | Spike (accidental malformed request) |
| V-42 | Search matches a product when the term appears (case-insensitive) in its name **or** category. "tshirt" returns 6 products, only 2 contain it in the name. A leading space changes the result (" top" → 12 not 14); not asserted. | Probe + test |

### 1.7 Observations added 2026-11-24 (Phase 2, UI)

All seen in Chromium with ad hosts blocked, using disposable accounts that were deleted afterwards.

| ID | Observation | How verified |
|---|---|---|
| V-43 | An account registered through the **UI** stores `birth_month` as the month number (`"6"`), while an account created through the **API** with `"June"` reads back `"June"`. Both read back through `getUserDetailByEmail`. Recorded as an observation, not claimed as a defect: the two entry points use different representations. | AE-01 first run failed on it; test oracle uses the number for UI-registered accounts (`expectedUserDetail(account, 'ui')`). |
| V-43b | Cart quantity 10 is accepted and totals 10 × unit price (A-07 confirmed for 10). The quantity input has `min="1"`, no `max`. 0, negative and non-numeric values were not tried and are not asserted. | Exploration + AE-12 boundary test |
| V-44 | A duplicate-email signup is answered at URL `/signup` with the message "Email Address already exist!" and the login page content (no account form). | Exploration + AE-04 |
| V-45 | **Order flow.** After "Place Order" the browser goes to `/payment`; paying with dummy values leads to `/payment_done/<total>` (the URL ends with the order total). The page shows "Order Placed!" and "Congratulations! Your order has been confirmed!". The published text "Your order has been placed successfully!" exists only as a hidden alert on `/payment`. The invoice link is `/download_invoice/<total>` and downloads **`invoice.txt` (64 bytes in the exploration run)** containing exactly `Hi <first> <last>, Your total purchase amount is <total>. Thank you`. | Exploration and flagship test |
| V-46 | Submitting the search box empty navigates to `/products?search=` and shows heading "All Products" with all 34 cards. A search with no match shows "Searched Products" with 0 cards. | Exploration + AE-08 |
| V-47 | Checkout address blocks (`#address_delivery`, `#address_invoice`) render: `h3` title, `Mr. First Last`, company, address 1, address 2, `City State Zip`, country, phone, one `li` each. Delivery and billing were identical for a fresh account. The order table has a final "Total Amount" row. A cart page has **no** grand-total row (totals only on checkout). A-04 confirmed. | Exploration + AE-15/16 |
| V-48 | **Script-bound controls.** Add-to-cart, "Proceed To Checkout" (an `<a>` with no `href`), the cart delete cross, and the category accordion do nothing if clicked before the page's scripts have run; the click is lost silently. Tests wait for the `load` state first. This explains 4 failures seen during the day (AE-09, AE-13, AE-15, AE-16); after the change each passed on re-run (AE-13 3/3). Evidence is circumstantial: it is not proven that `load` is the exact event the handlers wait for. | Failed runs, snapshot showing an href-less anchor, re-runs |
| V-49 | **Cart persistence (A-06).** In a clean session a guest cart survived login: 1 of 1 item present. In an earlier exploration the cart was empty after login when the same session had first made a failed login and a failed duplicate signup. Not reproduced since and **unexplained**; AE-14 only claims the clean-session case. | Exploration runs 2026-11-24 |
| V-50 | A registered user keeps their cart across logout and login (**not tested**; the logout redirect race in my exploration script ended the run). The logout link lands on `/login` (URL changes via redirect from `/logout`). | Exploration |
| V-51 | Heading text is uppercase through CSS only; the DOM text is mixed case ("Searched Products"). Matching is case-insensitive in tests. Success alerts exist hidden in the DOM (V-33); tests assert `toBeHidden()` before the action and `toBeVisible()` after. | Exploration |
| V-52 | The contact form submit shows a `confirm` dialog "Press OK to proceed!". The click does not return until the dialog is handled. After accepting, a success alert appears and a "Home" button links to `/`. | Exploration + AE-19 |
| V-53 | The recommended-items carousel has 6 items; the active slide shows the first ones. Adding from it works and the cart row matches the live catalogue price. The carousel can rotate, so the item is chosen from the active slide and checked against the API by product id. | Exploration + AE-21 |
| V-54 | The first exploration of the flow created one account (`qa.explore.<random>@example.com`) whose email was not printed before my script failed. It could not be identified or deleted. See section 5. | Run output |

### 1.8 Observations added 2026-11-30 (Phase 3, RCA evidence)

| ID | Observation | How verified |
|---|---|---|
| V-55 | **Baseline re-run on 2026-11-30 (05:58 UTC): 44 passed, 1 failed, 0 flaky.** The one failure is AE-15 (flagship). The 4 failures of 2026-11-24 (AE-14, AE-07 UI, AE-15, AE-16) did not recur as a set, so they were not a stable defect in the tests. | Full run, JSON report |
| V-56 | In **all 5 failures** across the two runs, the trace holds a site server error on the failing request: `GET /add_to_cart/1 → 503` (AE-14), `POST /api/searchProduct → 520` (AE-07, Cloudflare error page), `GET /account_created → 503` (AE-15, 24 Nov), `GET /view_cart → 503` plus a page snapshot of the site's "heavy load (queue full)" page (AE-16), `POST /payment → 503` (AE-15, 30 Nov). The rule-based RCA classifies all five as ENVIRONMENT_OR_NETWORK at confidence 0.80 (capped: single observation, no isolated re-run). **This is a hypothesis pending human review, not a verified root cause**; an isolated re-run has not been done. | `tools/rca` collector on archived runs; trace network records |
| V-57 | The site's 503 bodies were not stored in the trace (no response body reference), so the "heavy load" text is confirmed only for AE-16 (page snapshot) and AE-07 (error text shows a Cloudflare HTML page). | Trace inspection |
| V-58 | `POST /payment` is a non-idempotent submit: the existing retry-on-503 helper deliberately covers only navigation and idempotent API calls, so a 503 here fails the test. Whether to guard such steps is a human decision (not changed). | Code review of `BasePage.open` and `AutomationExerciseApi` |
| V-59 | **Evidence is perishable.** Playwright empties `test-results/` at the start of every run, and `--reporter=<x>` on the command line replaces the configured JSON/JUnit reporters. After running only the RCA unit tests, the JSON report from the baseline remained but its traces were gone. The collector detects missing or non-matching traces and lowers confidence instead of guessing. In CI the collector runs immediately after the tests. | Observed during Phase 3 |
| V-60 | The report's attachment paths are absolute and point into the live `test-results/` folder. A trace there can belong to a **later** run with the same folder name. The collector therefore re-roots paths onto an explicit results directory first and checks the trace start time against the recorded test start (15 s tolerance). | Bug found and fixed during Phase 3 |
| V-61 | **First policy-bounded re-run (2026-11-30 10:42 UTC, `rca:rerun` on the archived 24 Nov failures).** AE-14 and AE-07 each **passed 1/1** on a fresh run with new test data; AE-15 and AE-16 were skipped by policy (H-14). A pass shows the failure did not reproduce at that moment; it does not prove the original 5xx was transient, and it says nothing about AE-15/AE-16. Evidence: `reports/rca-sample-0124/rerun/`. | `rca:rerun` output and audit log |
| V-62 | It is **unknown whether a failed `POST /payment` (HTTP 503) creates an order server-side.** The published API has no order endpoint, and order history in the UI was not verified. This is why checkout scenarios are excluded from automatic re-runs (H-14). | Open question |
| V-63 | **3F, local CI-equivalent run (2026-11-30).** With `CI=true` (1 worker, 1 retry) the `@smoke` subset (`--project=api --project=ui`) ran **8 passed in 49 s**. `rca:collect`, `rca:analyze` and `rca:ai` then exited 0 (NO_FAILURES, 0 records, AI step skipped: no provider). HTML, JSON and JUnit reports were produced. This shows the commands work in the CI configuration; it is **not** a GitHub-hosted run. | Local run output |
| V-64 | `.github/workflows/playwright.yml` passes `actionlint` 1.7.12 with no findings, and `tests/rca/workflow.ci.spec.ts` (9 tests) parses it and checks the cron, triggers, read-only token, `if: always()` and `continue-on-error` on RCA steps, secret scoping, and artifact upload. These are static checks. **No GitHub run exists yet.** | actionlint output; unit tests |
| V-65 | **FI-02 trace evidence (2026-11-30).** A response produced by `page.route(...).fulfill()` appears in the Playwright trace as an ordinary network entry (here `GET /add_to_cart/1`, HTTP 503) **and carries its response headers**, so the marker header `x-fault-injection: FI-02` can be read from the trace. The console also reports the 503. This is what lets the RCA tell a test-controlled response from a real site 503. | `docs/evidence/fault-injection/fi-02/` |
| V-66 | **Smoke stability, three consecutive recorded runs (CI settings: 1 worker, 1 retry; `--project=api --project=ui --grep @smoke`): 8/8, 7 + 1 flaky, 8/8.** The flaky test is AE-11 (`GET /view_cart` answered 503 and the page showed the site's "heavy load (queue full)" page; it passed on retry). An earlier, **unrecorded** attempt (its JSON report was lost because of a `--reporter` override) showed the same pattern: 8/8, 8/8, 7 + 1 flaky, again AE-11 with the same signature from its trace. AE-11 therefore needed a retry in 2 of 6 smoke runs today. Every failed attempt is explained by a site 503, but run 2 was **not** clean, so the gate "three consecutive runs without unexplained failures" is met only in the sense of "every failure documented and triaged" (the assignment allows that wording). Evidence: `docs/evidence/runs/smoke-*.json`, `docs/evidence/rca-samples/smoke-2/`. | Run summaries, RCA sample |
| V-67 | **Full suite under CI settings (2026-11-30): 47 tests (API, UI, integration and the 2 FI targets) in 360 s: 46 passed first time, 0 failed, 1 flaky.** The flaky test is AE-16 (`POST /login` answered 503; passed on retry). Evidence: `docs/evidence/runs/full-1.json`, `docs/evidence/rca-samples/full-1/`. | Run summary, RCA sample |
| V-68 | **Site instability is recurring, not rare.** Across the 3G runs the site returned 503 at least in: FI-01 faulty run (on `/api/productsList`, absorbed by the client retry), smoke-2 (AE-11), the unrecorded attempt (AE-11), full-1 (AE-16). Retries (1 in CI) mask this at the cost of a flaky rate of about 2 to 3 percent of tests; without retries these would be red runs. | Run summaries |
| V-69 | `git blame` on a shallow clone points every line at the newest commit, so code-change evidence is refused for shallow repositories and the CI checkout for the test job uses `fetch-depth: 0`. | `tools/rca/git.ts`, workflow |
| V-71 | **First GitHub-hosted runs (2026-12-01, push events on `feat/api-ui-automation`).** Run #2 (`e1de21b`): `site-tests` green (8/8 smoke, RCA stages, artifact), `checks` red: `npm run test:rca` failed on Linux because a Windows-style path was kept unredacted in `codeChange.file` (`displayPath` redacted only its fallback branch). Not reproducible on Windows; fixed in `4198788` (redact the repo-relative branch too). Run #3 (`4198788`): both jobs green; 8 smoke tests in 15.5 s from a GitHub runner, so the site was reachable from the runner (A-16: one observation, not a guarantee); artifact `qa-report-46623611686` (214 KB). These are push runs only. | `docs/submission-pack.md` section 0 |
| V-70 | **PowerShell quirk:** `npm run <script> -- --flag value` loses the flags on Windows PowerShell; `npm run <script> '--' --flag value` (quoted `--`) works, and so does calling `npx tsx tools/...` directly. | Observed with `run:record` |

## 2. Assumptions to verify (do not rely on them yet)

| ID | Assumption | Why it matters | How/when to verify |
|---|---|---|---|
| A-01 | **CONFIRMED 2026-11-24 (exploration + AE-01).** Account-information form fields and labels match published TC 1 (title, name, email, password, date of birth, newsletter and offers checkboxes, first/last name, company, address 1/2, country, state, city, zipcode, mobile). The data-qa ids are `name`, `email`, `password`, `days`, `months`, `years`, `first_name`, `last_name`, `company`, `address`, `address2`, `country`, `state`, `city`, `zipcode`, `mobile_number`, `create-account`. Not observable without submitting signup. | Registration and address fixtures. | First implementation spike (approved account creation, disposable data). |
| A-02 | **CONFIRMED 2026-11-20 (V-34 to V-38).** `POST /api/createAccount` returns `responseCode` 201 "User created!"; `DELETE /api/deleteAccount` returns 200 "Account deleted!"; `PUT /api/updateAccount` returns 200 "User updated!"; `GET /api/getUserDetailByEmail` returns the stored details on success. Not probed because they change data. | AE-22, fixtures, cleanup. | Implementation spike with a unique disposable user. |
| A-03 | **CONFIRMED 2026-11-20 (V-36).** `verifyLogin` with valid details returns `responseCode` 200 "User exists!" (API 7). Needs an existing account. | AE-05. | After A-02. |
| A-04 | **CONFIRMED 2026-11-24 (V-47).** Delivery and billing address blocks on `/checkout` show registration data in a field-by-field readable structure. Not visible as a guest. | AE-16 assertions. | Implementation spike. |
| A-05 | **CONFIRMED 2026-11-24 (flagship test).** Registering at checkout (TC 14) returns the user to the home page after "Continue"; the cart items were still present when the test returned to the cart. | Flagship journey. | Implementation spike. |
| A-06 | **PARTLY CONFIRMED 2026-11-24 (V-49): holds in a clean session, one unexplained contrary observation.** Guest cart contents survive login (TC 20). | AE-14. | Implementation spike. |
| A-07 | **CONFIRMED for quantity 4 and 10 (V-43b); 0, negative and non-numeric still untested by design.** Quantity above 4 (for example 10 or 99) is accepted and totals are quantity × unit price. Quantity 0, negative or non-numeric is *not* officially supported, so no behaviour is asserted for those values. | AE-12 boundary. | Observe once, document, then decide the oracle. |
| A-08 | **CONFIRMED 2026-11-24 (V-45).** Invoice download is a file download event; the file is plain text `invoice.txt`. | AE-17. | Implementation spike. |
| A-09 | **PARTLY CONFIRMED 2026-11-20 (V-39): ad scripts mutate the DOM; click interception not yet observed.** Ads or overlay iframes can intercept clicks on some pages. Reported by the community but **not observed** here. | Locator and click reliability. | Observe during UI build; never use blanket force clicks. |
| A-10 | **CONFIRMED 2026-11-24 (V-46).** Search UI with an empty input behaves like the empty-parameter URL (V-23). | AE-08. | Browser check during implementation. |
| A-11 | **NOT TESTED (2026-11-24).** Only the missing-email case was automated (the browser blocks it, V-26). Contact form accepts a missing name/subject/message (only `email` is HTML-required). Outcome unknown. | AE-19 edge case. | Observe, then document oracle. |
| A-12 | **CONFIRMED 2026-11-24.** `example.com` addresses are accepted by UI signup and by `createAccount` (many accounts created). `example.invalid` was accepted by the API login check, which proves nothing about signup. | Unique-user generation. | Spike with the first disposable account. |
| A-13 | Product price and stock data stay stable between runs and during the daily 05:00 PKT run. | Flaky/false failures, RCA category `THIRD_PARTY_DEPENDENCY`. | Read prices live at test start, never hardcode them. |
| A-14 | **NO CHALLENGE SEEN on 2026-11-24** in 2 workers across about 6 full or partial runs (the full run had 0 HTTP 503s). Earlier 503s on 2026-11-20 are recorded in V-40. Two workers do not trigger rate limiting or Cloudflare challenges. | Repeatability gate. | Start with 1–2 workers; record any challenge as evidence. |
| A-15 | The scheduled run sits in an acceptable time window for the site (00:00 UTC). | CI evidence. | First scheduled run. |
| A-16 | GitHub-hosted runner IP addresses are **not** blocked or challenged by the site's Cloudflare protection. Locally the site returns intermittent 503/520 (V-40); a runner could see more. | The CI result may differ from local runs, and RCA would then show ENVIRONMENT_OR_NETWORK. | First manual `workflow_dispatch` run after the branch is pushed. |
| A-17 | Scheduled workflows only run from the repository's default branch, and `workflow_dispatch` appears in the Actions tab only once the file exists on the default branch. | The 05:00 PKT schedule will not fire from `feat/api-ui-automation`. | Confirm after the branch is merged to `main` by a human. |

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

## 5. Residual disposable accounts (cleanup ledger)

| Date | Source | Count | Evidence | Status |
|---|---|---|---|---|
| 2026-11-20 | Two `deleteAccount` calls failed with HTTP 503 at 12:01 UTC, before retry handling existed. Tests: "[AE-22] account lifecycle" and "[AE-22] deleting with a wrong password…". | up to 2 | `reports/cleanup-log.jsonl` entries `FAILED` (that log was later reset, so the entries are no longer on disk; the failure text was seen in the run output). The synthetic emails were not logged at that time, so the accounts cannot be identified. The site has no list or search endpoint for accounts. | **Unresolved. Cannot be verified or removed.** A 503 may or may not have prevented the deletion, so it is "up to" 2. |
| 2026-11-20 | Two manual spike accounts created with curl | 2 | Both deleted; `getUserDetailByEmail` returned 404 afterwards for the second; the first was confirmed by a 200 "Account deleted!" followed by 404 on read. | Resolved |
| 2026-11-24 | Phase 2 exploration, first run: my script failed before printing the account email (`qa.explore.<random>@example.com`). | 1 | Run output showed an account was created ("Account Created!" reached) but the email was not recorded. | **Unresolved. Cannot be identified or removed.** |
| 2026-11-24 | Exploration runs 2 to 5 (`qa.explore.50e934bf`, `qa.explore2…5`) | 5 | Each printed `Account deleted!` from the cleanup call (run 2 deleted through the UI). | Resolved |
| 2026-11-24 | Phase 2 official full run and three smoke runs | 0 | Cumulative cleanup log after all of them: 12 `DELETED`, 3 `ALREADY_ABSENT`, 0 `FAILED`. | Resolved |

Total possibly remaining on the site from our activity: **up to 3** (two from 2026-11-20, one from 2026-11-24). None carries real personal data (synthetic names, `example.com` addresses). Caveat: the cleanup log of the debugging runs earlier on 2026-11-24 was overwritten when it was reset before the official run. No cleanup error appeared in their console output, but that is not verified from the log, so the true number could be higher.

Accounts from the other test runs on 2026-11-20 (before the closure run) were logged as `DELETED` or `ALREADY_ABSENT` except the two above (cumulative log read at 12:05 UTC: DELETED=27, ALREADY_ABSENT=6, FAILED=2).

