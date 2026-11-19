# Requirements Traceability Matrix

Source: assignment section 5 (AE-01 to AE-24), published UI cases TC 1–26, published API cases API 1–14.
Observation IDs (`V-xx`, `A-xx`, `C-xx`) refer to [assumptions-log.md](./assumptions-log.md).
Status values: `Designed` (specified here, not automated), `In progress`, `Passing`, `Blocked (site)`, `Dropped (reason)`. All rows are currently `Designed`.
Evidence column: the artifact that will prove the result (Playwright trace on failure, screenshot, JUnit/JSON entry, API response snapshot). Links are added when tests exist.
Every test title will start with `[AE-xx][Pn]`, and every assertion group will be tagged with the scenario ID and risk.

## 1. Scenario matrix

| ID | Pri | Feature | Steps (own design, not a copy of the published steps) | Test data | Expected outcome / oracle (beyond page visibility) | Layer | Source mapping | Evidence | Status |
|---|---|---|---|---|---|---|---|---|---|
| AE-01 | P0 | Account registration | Open Signup/Login; start signup with a unique name and email; fill the account form from the fixture; create account; verify logged-in state; verify stored details through the API; delete the account | Generated unique user and address fixture (see strategy section 7) | "Account Created" shown; header shows "Logged in as `<generated name>`"; `getUserDetailByEmail` returns the fixture name and address fields (A-02); account deleted and cleanup logged. Negative variant: a required field left empty keeps the user on the form (oracle observed first, A-01) | UI + API | TC 1; API 11–14 (supporting) | Trace, API response, cleanup log | Designed |
| AE-02 | P0 | Valid login / logout | Provision a user through the API; log in through the UI; verify logged-in state; log out; verify return to login page and that the logged-in header is gone | API-provisioned unique user | Header shows the user's name after login; after logout the "Login to your account" form is shown and the logged-in header is absent; cleanup via API | UI | TC 2, TC 4 | Trace, screenshot | Designed |
| AE-03 | P0 | Invalid login | Submit a non-existent email with a wrong password on the UI; send the same values to `verifyLogin` | Generated non-existent email, dummy password | UI error text "Your email or password is incorrect!" is visible and the user stays logged out; API `responseCode` 404 "User not found!" (V-14) | UI + API | TC 3; API 10 | Trace, API snapshot | Designed |
| AE-04 | P1 | Duplicate registration | Create a user via API; attempt UI signup with the same email | API-provisioned user | UI error "Email Address already exist!" is visible and no second account form appears; cleanup via API | UI | TC 5 | Trace | Designed |
| AE-05 | P1 | Login API validation | Call `verifyLogin` with valid details, missing email, and invalid details | Provisioned user; dummy password | Valid: body `responseCode` 200 "User exists!" (A-03). Missing email: 400 with documented message (V-12). Invalid: 404 "User not found!" (V-14). HTTP status is 200 in all cases (V-04 to V-15) | API | API 7, 8, 10 | API response snapshots | Designed |
| AE-06 | P0 | Product catalogue | Open Products; read all cards; open the first product's details | Live `productsList` | UI card count equals API count (34 today, V-17); name and price on the card match the API record; details page shows category, availability, condition and brand matching the API | UI + API | TC 8; API 1 | Trace, API snapshot | Designed |
| AE-07 | P0 | Search relevance | Search a known term on the UI; compare with the API search | Term chosen from live catalogue data (initially `top`, `tshirt`) | Heading "Searched Products"; every card name relates to the term; UI result set equals API `searchProduct` result set (14 for `top`, 6 for `tshirt`, V-22) | UI + API | TC 9; API 5 | Trace, API snapshot | Designed |
| AE-08 | P1 | Search empty/invalid | Search a term with no matches; search with an empty input; call the API without the parameter | `zzzzqqqq`, empty string | Zero-result: heading shown and 0 cards (V-22), API 200 with empty list (V-10). Empty term: observed behaviour asserted once confirmed (A-10). API missing parameter: `responseCode` 400 with documented message (V-11) | UI + API | Discovery; API 6 | Trace, API snapshot | Designed |
| AE-09 | P1 | Category filtering | Open a Women sub-category, then a Men sub-category | Category links (V-21) | Heading matches the clicked sub-category (resolves C-01); every product shown belongs to that category per API data; the second category shows a different set | UI | TC 18 | Trace | Designed |
| AE-10 | P1 | Brand filtering | Open one brand, then another | Brand names (V-18) | Heading "Brand - `<name>`"; displayed count equals the sidebar count and the API product count for that brand; second brand shows a different set | UI + API | TC 19; API 3 | Trace, API snapshot | Designed |
| AE-11 | P0 | Cart multiple items | Add two distinct products; open the cart | Two live products and their prices | Both rows present with the correct name and unit price; quantity 1 each; line totals equal price × quantity; any displayed cart total equals the sum | UI | TC 12 | Trace, screenshot | Designed |
| AE-12 | P0 | Quantity calculation | Open product details; set quantity to 4; add to cart; open the cart. Boundary: one additional accepted quantity observed first | Live product; quantities 4 and one observed larger value (A-07) | Cart quantity equals 4; line total equals 4 × unit price. No assertion for 0, negative or non-numeric values | UI | TC 13 | Trace | Designed |
| AE-13 | P0 | Remove from cart | Add two products; remove one | Two live products | Removed row is gone; the other row and its totals remain correct; removing the last row shows the empty-cart message (V-30) | UI | TC 17 | Trace | Designed |
| AE-14 | P0 | Cart persists on login | As a guest, search and add products; log in as a provisioned user; reopen the cart | Provisioned user; live product | The same items and quantities are present after login (A-06); no duplicate rows | UI | TC 20 | Trace | Designed |
| AE-15 | P0 | End-to-end order (flagship) | See strategy section 8 and the ten-step flow below | Unique account + address fixture; two live products; dummy payment values | All checkpoints in section 3 of this document | UI | TC 14–16 (primary path TC 14; TC 15/16 as stretch variants) | Trace, screenshots, invoice file, cleanup log | Designed |
| AE-16 | P0 | Address consistency | Register a unique user; add a product; open checkout | Address fixture | Delivery and billing address fields equal the fixture, field by field (A-04); `getUserDetailByEmail` returns the same address | UI + API | TC 23; API 14 | Trace, API snapshot | Designed |
| AE-17 | P1 | Invoice download | Complete the purchase; trigger the invoice download | Output of AE-15 | Playwright download event fires; file is non-empty; type and content are plausible and contain the order's product names and the total when parseable (A-08) | UI | TC 24 | Downloaded file, trace | Designed |
| AE-18 | P1 | Product review | Open a product; submit a review | Dummy name, `example` email, review text | Success message element is visible (not merely present in the DOM, V-33) | UI | TC 21 | Trace | Designed |
| AE-19 | P1 | Contact form upload | Fill the contact form; attach a small generated text file; submit; accept the dialog | Generated file in a temp folder | Success message visible after the dialog; Home returns to the home page. Edge variant: required-email-missing blocked by the browser (V-26) | UI | TC 6 | Trace | Designed |
| AE-20 | P2 | Subscriptions | Subscribe from the home page and from the cart page | Dummy email | Success message element visible after the click on each page (V-33, V-29) | UI | TC 10, TC 11 | Trace | Designed |
| AE-21 | P2 | Recommended items | Scroll to Recommended Items; add one to the cart | None | Recommended item appears in the cart with the right name | UI | TC 22 | Trace | Designed |
| AE-22 | P1 | Account API CRUD | Create a unique user; read it back; update it; delete it; confirm it is gone | Unique user payload | Create → 201 "User created!"; read returns the payload; update → 200 "User updated!" and read-back shows the change; delete → 200 "Account deleted!"; read after delete → not found (all A-02, body `responseCode`) | API | API 11–14 | API snapshots, cleanup log | Designed |
| AE-23 | P1 | API method validation | Send POST to `productsList`, PUT to `brandsList`, DELETE to `verifyLogin` | None | Each returns HTTP 200 with body `responseCode` 405 "This request method is not supported." (V-05, V-07, V-13) | API | API 2, 4 (+ API 9 as supplement, C-02) | API snapshots | Designed |
| AE-24 | P1 | UI/API consistency | Compare UI listings with API data for products and brands | Live API data | Product total and per-brand counts agree between UI and API (34 and the V-18 values) | UI + API | API 1, 3 | Trace, API snapshots | Designed |

## 2. Flagship journey (AE-15) step map

| Step | Action | Evidence of correctness |
|---|---|---|
| 1 | Generate a unique account and address fixture | Fixture object with unique email |
| 2 | Search a known live product; read name and unit price | Name and price captured for later comparison |
| 3 | Open details; quantity 4; add to cart | Cart row: name, quantity 4, total = 4 × unit price |
| 4 | Add a second distinct product | Two rows, each line total correct; overall total equals the sum where shown |
| 5 | Proceed to checkout; register at checkout; return to cart (decision: UI register during checkout) | Logged-in header shows the fixture name; cart items preserved (A-05) |
| 6 | Verify delivery and billing addresses | Field-by-field comparison with the fixture |
| 7 | Add order comment; fill dummy payment fields; submit | "Your order has been placed successfully!" element visible |
| 8 | Capture the invoice through the download event | File exists, is non-empty, content/type plausible |
| 9 | Delete the account; run cleanup in failure paths too | Cleanup status logged (UI delete, then API delete as safety net) |
| 10 | On failure keep trace and screenshots | Artifacts in the report, assertions tagged `[AE-15][P0]` |

## 3. Flagship validation checkpoints

1. Unique fixture, no dependency on other tests.
2. Captured name and unit price equal the live API data.
3. Quantity 4 line total = 4 × unit price.
4. Second product line total correct; overall arithmetic correct.
5. Delivery and billing addresses match the fixture field by field.
6. Order success message is visible after dummy payment.
7. Invoice download event received, file non-empty, content plausible.
8. Account removed; cleanup status recorded even on failure.
9. No card or personal data in logs, traces or reports (dummy values only).

## 4. Coverage maps

### 4.1 Published UI cases (TC 1–26)

| TC | Covered by | Note |
|---|---|---|
| 1 | AE-01 | |
| 2, 4 | AE-02 | |
| 3 | AE-03 | |
| 5 | AE-04 | |
| 6 | AE-19 | |
| 7 | Out of scope | Navigation only, no business risk |
| 8 | AE-06 | |
| 9 | AE-07 | |
| 10, 11 | AE-20 | |
| 12 | AE-11 | |
| 13 | AE-12 | |
| 14 | AE-15 (primary) | |
| 15, 16 | AE-15 variants (stretch) | |
| 17 | AE-13 | |
| 18 | AE-09 | C-01 |
| 19 | AE-10 | |
| 20 | AE-14 | |
| 21 | AE-18 | |
| 22 | AE-21 | |
| 23 | AE-16 | |
| 24 | AE-17 | |
| 25, 26 | Out of scope | Scrolling only; recorded as a coverage gap |

### 4.2 Published API cases (API 1–14)

| API | Assertion ID | Scenario | Probed on 2026-11-19? |
|---|---|---|---|
| 1 GET productsList | A-API-01 | AE-06, AE-24 | Yes (V-04) |
| 2 POST productsList | A-API-02 | AE-23 | Yes (V-05) |
| 3 GET brandsList | A-API-03 | AE-10, AE-24 | Yes (V-06) |
| 4 PUT brandsList | A-API-04 | AE-23 | Yes (V-07) |
| 5 POST searchProduct | A-API-05 | AE-07 | Yes (V-08 to V-10) |
| 6 POST searchProduct, no param | A-API-06 | AE-08 | Yes (V-11) |
| 7 POST verifyLogin, valid | A-API-07 | AE-05 | No (needs an account) |
| 8 POST verifyLogin, no email | A-API-08 | AE-05 | Yes (V-12) |
| 9 DELETE verifyLogin | A-API-09 | AE-23 (supplement) | Yes (V-13) |
| 10 POST verifyLogin, invalid | A-API-10 | AE-03, AE-05 | Yes (V-14) |
| 11 POST createAccount | A-API-11 | AE-22 | No (mutates data) |
| 12 DELETE deleteAccount | A-API-12 | AE-22 | No (mutates data) |
| 13 PUT updateAccount | A-API-13 | AE-22 | No (mutates data) |
| 14 GET getUserDetailByEmail | A-API-14 | AE-16, AE-22 | Negative case only (V-15) |

Fourteen distinct API assertions are designed; the assignment minimum is eight, including positive and negative cases.

## 5. Count check against the acceptance gates

| Gate | Requirement | Design |
|---|---|---|
| UI scenarios | At least 18 | 20 (AE-01 to AE-04, AE-06 to AE-21); the 18 P0/P1 ones alone satisfy the gate, AE-20 and AE-21 are buffer |
| Negative/edge cases | At least 6 | AE-03, AE-04, AE-08 (zero-result and empty), AE-12 (boundary), AE-19 (edge), AE-01 (missing field variant), plus API negatives in AE-05, AE-23 |
| API assertions | At least 8 | 14 |
| Cross-layer | AE-24 | AE-24 plus the UI/API halves of AE-06, AE-07, AE-10, AE-16 |
