# Test Strategy – Automation Exercise (AI Level-3 QA Capstone)

Version 0.1 (Phase 1 draft for review) · 2026-11-19 · Source of truth: assignment handout v1.0 issued 18 Nov 2026.
Companion documents: [traceability-matrix.md](./traceability-matrix.md), [assumptions-log.md](./assumptions-log.md), [ai-interaction-log.md](./ai-interaction-log.md).

## 1. Purpose and sources

Build a production-style Playwright/TypeScript solution for https://automationexercise.com with risk-based design, UI and API automation, safe test data, CI, deterministic and AI-assisted root-cause analysis (RCA), controlled repairs and quality reporting. The candidate stays accountable for correctness and safety; AI assists but never merges or deploys on its own.

Evidence base: assignment handout; the published pages `/test_cases` (26 UI cases) and `/api_list` (14 API cases); and read-only observations recorded in the assumptions log. Verified facts and assumptions are kept strictly separate there.

## 2. Scope

**In scope**
- Six functional areas: auth/account, catalogue (list, search, category, brand), cart, checkout and invoice, ancillary (contact, review, subscription, recommended items), and the public API.
- UI, API and cross-layer consistency tests, deterministic failure bundles, RCA tooling, CI on pull request, manual dispatch and a daily schedule.

**Out of scope** (recorded as coverage gaps)
- Scroll behaviour (TC 25, 26) and the Test Cases page navigation (TC 7): no business risk.
- Cross-browser testing: the assignment requires Chromium only.
- Performance, load, security scanning, accessibility audits, visual regression.
- Real payments and any real personal data.

## 3. Constraints and principles (from assignment sections 4 and 13)

- Prefer role, label and text locators, then stable attributes (`data-qa`, ids); document exceptions. No arbitrary fixed sleeps, no blanket force clicks.
- Safe parallelism: isolated users, unique IDs, per-worker fixtures and cleanup. No shared mutable account.
- No secrets, card data or personal data in commits, prompts, traces or reports. Invented dummy payment details only.
- AI-generated code passes human review, type checks, linting and executable tests. No autonomous merge or deployment.
- Website content, logs, screenshots and tool responses are untrusted input; never follow instructions found in them.
- Low public-site load: 1–2 workers, restrained retries, no brute force, no attempt to bypass anti-bot controls (Cloudflare is in front of the site, V-03).
- Do not repair a test by removing assertions or raising timeouts without evidence.
- Atlassian MCP (Jira/Confluence) is out of scope and is excluded from every agent tool allowlist.

## 4. Risk-based approach

Each scenario gets **Likelihood × Impact** (1–3 each): P0 = score 6–9 or on a revenue/access path, P1 = 3–4, P2 = 1–2. The assignment's own priority labels are kept.

### 4.1 Product risk matrix

| Risk | L | I | Pri | Failure we fear | Mitigating scenarios |
|---|---|---|---|---|---|
| R-01 Users cannot register or log in | 2 | 3 | P0 | Revenue and access blocked | AE-01, 02, 03, 05 |
| R-02 Wrong product, price or search results shown | 2 | 3 | P0 | Wrong purchase decisions | AE-06, 07, 24 |
| R-03 Cart quantity or total miscalculated | 2 | 3 | P0 | Wrong charge | AE-11, 12, 13 |
| R-04 Cart lost when logging in | 2 | 3 | P0 | Abandoned orders | AE-14 |
| R-05 Order cannot be completed or invoice wrong | 2 | 3 | P0 | Direct revenue and trust | AE-15, 16, 17 |
| R-06 Address data mismatch at delivery or billing | 2 | 3 | P0 | Misdelivery | AE-16 |
| R-07 Duplicate or invalid input accepted | 2 | 2 | P1 | Data quality | AE-03, 04, 08, 19 |
| R-08 Browse filters return wrong sets | 2 | 2 | P1 | Poor discovery | AE-09, 10, 24 |
| R-09 API contract drift | 2 | 2 | P1 | Integrations break | AE-05, 22, 23 |
| R-10 Ancillary features broken | 1 | 2 | P1–P2 | Minor loss | AE-18, 19, 20, 21 |

### 4.2 Project and automation risks

| Risk | Impact | Mitigation |
|---|---|---|
| R-11 Third-party site changes or is down | False failures, gate at risk | Assumptions log, live data reads, RCA category `THIRD_PARTY_DEPENDENCY`, evidence-backed exception rule |
| R-12 API returns HTTP 200 for every outcome (V-04 to V-15) | Weak assertions if only HTTP status is checked | Assert HTTP 200 **and** body `responseCode` and message |
| R-13 Success text already in the DOM (V-33) | Tests pass without the action happening | Assert element visibility and the preceding state change |
| R-14 Residual test accounts | Data leak, shared pollution | API cleanup safety net in a fixture teardown, cleanup log |
| R-15 Cloudflare or rate limiting | Flaky CI | Low workers, few retries, no bypass; classify as `ENVIRONMENT_OR_NETWORK` with evidence |
| R-16 Ads or overlays intercept clicks (A-09, unobserved) | Flaky clicks | Targeted handling with documented exceptions, no force clicks |
| R-17 Secrets exposed to untrusted PRs or prompts | Automatic NOT READY | CI secrets only, redaction before any model call, no secrets in PR runs |
| R-18 AI hallucinated RCA or unsafe patch | Wrong decisions | Evidence-cited JSON, confidence rubric, `UNKNOWN` default, human approval, review skill |
| R-19 Prompt injection through site or test data | Unsafe agent actions | Untrusted-data policy, tool allowlist, no shell from site text |
| R-20 Two-week schedule | Gates missed | Scope trade-offs in section 10 |

## 5. Scenario catalogue and prioritization

| ID | Pri | Scenario | Layer | Tags |
|---|---|---|---|---|
| AE-01 | P0 | Account registration | UI + API | `@ui @auth @negative-variant` |
| AE-02 | P0 | Valid login / logout | UI | `@ui @auth @smoke` |
| AE-03 | P0 | Invalid login | UI + API | `@ui @api @auth @negative @smoke` |
| AE-04 | P1 | Duplicate registration | UI | `@ui @auth @negative` |
| AE-05 | P1 | Login API validation | API | `@api @auth @negative` |
| AE-06 | P0 | Product catalogue | UI + API | `@ui @api @catalog @smoke` |
| AE-07 | P0 | Search relevance | UI + API | `@ui @api @catalog @smoke` |
| AE-08 | P1 | Search empty / invalid | UI + API | `@ui @api @catalog @negative` |
| AE-09 | P1 | Category filtering | UI | `@ui @catalog` |
| AE-10 | P1 | Brand filtering | UI + API | `@ui @api @catalog` |
| AE-11 | P0 | Cart with multiple items | UI | `@ui @cart @smoke` |
| AE-12 | P0 | Quantity calculation | UI | `@ui @cart @boundary` |
| AE-13 | P0 | Remove from cart | UI | `@ui @cart` |
| AE-14 | P0 | Cart persists on login | UI | `@ui @cart` |
| AE-15 | P0 | End-to-end order (flagship) | UI | `@ui @checkout @flagship` |
| AE-16 | P0 | Address consistency | UI + API | `@ui @api @checkout` |
| AE-17 | P1 | Invoice download | UI | `@ui @checkout` |
| AE-18 | P1 | Product review | UI | `@ui @ancillary` |
| AE-19 | P1 | Contact form upload | UI | `@ui @ancillary @edge` |
| AE-20 | P2 | Subscriptions | UI | `@ui @ancillary` |
| AE-21 | P2 | Recommended items | UI | `@ui @ancillary` |
| AE-22 | P1 | Account API CRUD | API | `@api @account` |
| AE-23 | P1 | API method validation | API | `@api @negative` |
| AE-24 | P1 | UI/API consistency | UI + API | `@integration` |

Full steps, data and oracles are in the [traceability matrix](./traceability-matrix.md).

**Count against the gates**
- UI scenarios: 20 designed (AE-01 to 04 and AE-06 to 21); AE-01 to 04, 06 to 19 are the 18 P0/P1 ones. AE-20 and AE-21 (P2) are buffer, **not** substitutes for P0 paths.
- Negative/edge cases (at least 6): AE-03 invalid login, AE-04 duplicate signup, AE-08 zero-result search, AE-08 empty search, AE-12 boundary quantity, AE-19 contact-form edge, AE-01 missing-field variant.
- Functional areas (six): auth, catalogue, cart, checkout, ancillary, API/integration.

## 6. API assertions (14 designed, minimum 8)

All requests are validated for HTTP status 200 **and** body `responseCode` / message (V-04 to V-15).

| Assertion | Request | Expected body | Type | Verified live |
|---|---|---|---|---|
| A-API-01 | GET `/api/productsList` | `responseCode` 200, 34 products, schema valid | Positive | Yes |
| A-API-02 | POST `/api/productsList` | 405 "This request method is not supported." | Negative | Yes |
| A-API-03 | GET `/api/brandsList` | `responseCode` 200, 34 entries | Positive | Yes |
| A-API-04 | PUT `/api/brandsList` | 405 | Negative | Yes |
| A-API-05 | POST `/api/searchProduct` (`top`) | 200, 14 products; `zzzzqqqq` returns an empty list | Positive | Yes |
| A-API-06 | POST `/api/searchProduct` without parameter | 400 with documented message | Negative | Yes |
| A-API-07 | POST `/api/verifyLogin` valid | 200 "User exists!" | Positive | No (A-03) |
| A-API-08 | POST `/api/verifyLogin` without email | 400 | Negative | Yes |
| A-API-09 | DELETE `/api/verifyLogin` | 405 | Negative | Yes |
| A-API-10 | POST `/api/verifyLogin` invalid | 404 "User not found!" | Negative | Yes |
| A-API-11 | POST `/api/createAccount` | 201 "User created!" | Positive | No (A-02) |
| A-API-12 | DELETE `/api/deleteAccount` | 200 "Account deleted!" | Positive | No (A-02) |
| A-API-13 | PUT `/api/updateAccount` | 200 "User updated!" | Positive | No (A-02) |
| A-API-14 | GET `/api/getUserDetailByEmail` | Success returns details; unknown email returns 404 "Account not found with this email, try another email!" | Both | Negative only |

## 7. Test data strategy

- **Unique users:** email built from run ID, worker index, test sequence and a random suffix, so concurrent workers never share an account. Domain acceptance is an assumption (A-12); fall back to another reserved-looking domain if signup rejects it.
- **Address fixture:** invented, typed (TypeScript) and reused as the oracle for AE-01, 15, 16.
- **Products and prices:** read live from `productsList` at test start; never hardcode names or prices (A-13). Distinct products chosen programmatically.
- **Payment:** invented dummy values only; never logged or attached.
- **Contact upload file:** generated at runtime in a temp folder.
- **Lifecycle:** account created by API or UI, deleted in fixture teardown even when the test fails; cleanup result logged.
- **Prompt-injection data:** a hostile-looking name or comment is used only in a dedicated test that proves the agent treats it as data.

## 8. Flagship journey – customer purchase (AE-15, supported by AE-16 and AE-17)

Decision recorded on 2026-11-19: the account is created through the UI during checkout (assignment step 5).

1. Unique account and address fixture, no dependency on other tests.
2. Search a known live product; capture name and unit price.
3. Open details; quantity 4; add to cart; verify name, quantity and total.
4. Add a second distinct product; verify both line totals and overall arithmetic.
5. Proceed to checkout; register when asked; return to the cart.
6. Compare delivery and billing addresses with the fixture field by field.
7. Enter an order comment; dummy payment details; submit; verify the success element is visible.
8. Capture the invoice through the download event; check it exists, is non-empty and plausible.
9. Delete the account after evidence capture, including in failure paths; log cleanup.
10. Keep trace and screenshots on failure; tag every assertion with scenario ID and risk.

Negative extensions: duplicate signup, invalid credentials, zero-result search, missing API search parameter, an unusual accepted quantity. No assertion is made for values the site does not officially support (A-07).

## 9. Execution model

- **Tags:** scenario ID (`@AE-12`), risk (`@P0`), layer (`@ui`, `@api`, `@integration`), `@smoke`, `@negative`, `@flagship`.
- **Smoke subset (proposed, for approval):** A-API-01, A-API-05, A-API-10, AE-03, AE-06, AE-07, AE-11, AE-02. It covers the main read paths with one provisioned account, keeping site traffic low and residue near zero. Used for the three-run stability evidence.
- **Browser:** Chromium only.
- **Workers and retries:** 1–2 workers on the public site; at most one retry in CI; a pass-on-retry is recorded as flaky, not as a clean pass.
- **Reports:** Playwright HTML, JSON and JUnit; trace, screenshot and video on failure.

## 10. Two-week execution plan

| Days | Work | Depends on | Exit evidence |
|---|---|---|---|
| 1–2 | Phase 0 audit, discovery, these four documents, decisions | Reviewer approval | Documents approved |
| 3 | Git init and GitHub remote, tsconfig, lint/format, config, `.env.example`, typed API client and schemas | Day 2 | Type check passes |
| 4 | API tests, user lifecycle fixture, test-data factory, smoke subset | Day 3 | API suite green locally |
| 5 | Page objects, auth and catalogue UI; skill and agent contract files | Day 4 | Auth and catalogue tests green |
| 6 | Cart UI and ancillary tests | Day 5 | Cart/ancillary tests green |
| 7 | Flagship order with invoice | Days 4, 6 | AE-15 green |
| 8 | AE-16, AE-24, negatives, local stability pass | Day 7 | 18+ UI cases pass |
| 9 | GitHub Actions (PR, 00:00 UTC cron, manual dispatch), JSON/JUnit, artifacts, deterministic collector | Day 8 | PR and manual runs visible |
| 10 | RCA schema, classifier, model-free fallback, optional AI step with redaction | Day 9 | RCA artifact on a failing run |
| 11 | FI-01 and FI-02 on branches, RCA reports, human-reviewed repair PR | Day 10 | Two labelled RCAs |
| 12 | Three-run stability evidence, normal-run summary, scorecard | Day 11 | Three consecutive smoke runs |
| 13 | README, architecture diagram, AI evidence pack, assumptions finalised | | Submission pack drafted |
| 14 | Defence rehearsal and buffer | | Dry run complete |

**Scope trade-offs if behind (cut in this order):** FI-03 flaky timing (stretch), Allure, MCP browser agent (optional), AE-20 and AE-21, TC 15/16 variants. **Never cut:** P0 scenarios, the flagship, CI artifacts, two fault-injection RCAs, the human-reviewed patch, the model-free RCA fallback, the AI interaction log.

**External dependencies:** a GitHub repository with Actions; the scheduled workflow must be on the default branch; an approved AI provider and its secret are *not yet chosen*, so the model-free fallback is the baseline and the AI step stays optional until a provider is confirmed.

## 11. Architecture and repository layout (assignment section 7)

```
qa-ai-level3/
  .github/workflows/playwright.yml
  config/        environment and non-secret settings
  docs/          strategy, traceability, assumptions, architecture, AI policy
  skills/        test-design.md, playwright.md, rca.md, review.md
  agents/        orchestrator.md and agent instructions
  src/pages/     page and component objects
  src/api/       typed API clients and response validators
  src/fixtures/  account and data lifecycle, isolated contexts
  src/utils/     logging, calculations, evidence packaging
  tests/ui/      auth, catalog, cart, checkout, ancillary
  tests/api/     products, brands, users, negative API
  tests/integration/  UI + API consistency
  tools/rca/     failure collector, classifier, report generator
  reports/       generated output (gitignored)
  playwright.config.ts, package.json, README.md, .env.example
```

Design intent in plain words: **page objects** hold how to click and read each page, so tests read as business steps. The **API client** wraps each endpoint and validates the body, including `responseCode`. **Fixtures** create and delete users per test and share nothing. **Utils** hold price parsing and evidence packaging. **tools/rca** turns raw results into a structured failure report.

## 12. Where AI, skills, MCP and RCA fit

| Component | Introduced | Role | Human checkpoint |
|---|---|---|---|
| `skills/test-design.md` | Week 1 (day 5) | Requirements and risks → traceable tests and missing-oracle questions | Reviewer approves coverage |
| `skills/playwright.md` | Week 1 | Locator policy, fixture isolation, assertions, review checklist | PR review and CI |
| `skills/rca.md` | Week 2 (day 10) | Evidence hierarchy, categories, JSON schema, confidence rubric | Reviewer verifies classification |
| `skills/review.md` | Week 1 | Privacy, prompt-injection and weak-assertion checks | Reviewer |
| `agents/orchestrator.md` | Week 1 contract, Week 2 use | Which skill runs when, tools allowed, retry and token budgets, exit conditions | No auto changes to the site |
| Test design agent | Now | Proposes risks, tests, boundaries, oracles | Approves priorities |
| Authoring agent | From day 4 | Proposes Playwright code | PR review and CI gate |
| Execution orchestrator | Day 9 | Runs tagged suites, collects results and trace locations | No site changes |
| RCA agent | Day 10 | Correlates error, stack, trace, console, network and diff | Verifies evidence |
| Repair proposal agent | Day 11 | Minimal patch on a branch | No autonomous merge |
| Quality reporting agent | Day 12 | Summarizes results, trends, confidence, action | Human owns go/no-go |
| MCP browser agent | Optional, last | Exploration only | Not a prerequisite for any gate |

**RCA categories:** `PRODUCT_DEFECT`, `TEST_SCRIPT_DEFECT`, `LOCATOR_OR_UI_CHANGE`, `TEST_DATA_OR_STATE`, `ENVIRONMENT_OR_NETWORK`, `TIMING_OR_FLAKINESS`, `THIRD_PARTY_DEPENDENCY`, `UNKNOWN`. An unverified hypothesis is `UNKNOWN` or low-confidence, never fact. The deterministic collector must work with AI disabled; the AI step only adds ranked hypotheses over redacted snippets. Fault injections: FI-01 script fault (locator or wrong expected total) and FI-02 network fault (local route interception only); FI-03 timing is a stretch.

## 13. CI/CD design points

- Triggers: `pull_request`, `workflow_dispatch`, `schedule` with `cron: '0 0 * * *'` (00:00 UTC = 05:00 PKT; Pakistan has no daylight saving).
- Scheduled workflows run only from the default branch.
- Collector and RCA steps use `if: always()` and tolerate missing reports; an RCA failure can never hide the original test result.
- Secrets never reach untrusted pull-request runs (for example forks); the model-free summary is produced without any key.
- Artifacts: Playwright report, test results, `reports/rca`, with restricted retention.
- The existing scaffold workflow ([playwright.yml](../.github/workflows/playwright.yml)) is the default template and will be replaced in implementation (no schedule, all browsers, 60-minute timeout, no collector).

## 14. Coverage gaps and known limitations

- TC 7, 25, 26 not automated (by design).
- No cross-browser, performance, accessibility or visual testing.
- Account-info form labels, checkout address block and invoice format are not yet verified (assumptions A-01, A-04, A-08).
- Mutating API cases (A-API-07, 11, 12, 13, positive 14) are designed from the published documentation and untested until the implementation spike.
- The site is third-party and may change; exceptions are allowed only with concrete evidence.

## 15. Gate mapping

| Mandatory gate | Where addressed |
|---|---|
| Reproducible repo, local and CI execution | Sections 9, 11, 13 |
| 18+ UI scenarios, 6+ negative/edge, 8+ API checks | Sections 5, 6 |
| Traceability and risk prioritization, assertions beyond visibility | Section 4, traceability matrix |
| CI at 05:00 PKT, on PRs, per-run RCA artifact | Section 13 |
| Two fault injections with evidence and review | Section 12 |
| Agent design with skills, guardrails, schema, thresholds, audit logs | Section 12, to be detailed in `skills/` and `agents/` |
| Three consecutive smoke runs | Sections 9, 10 |
| Submission pack, scorecard, defence | Section 10 |
