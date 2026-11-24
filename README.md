# qa-ai-level3 — Playwright + Agentic RCA for Automation Exercise

Playwright/TypeScript solution for https://automationexercise.com (third-party practice site). Assignment: *AI Level-3 Quality Engineering*, v1.0.
Strategy, traceability, assumptions and the AI log are in [docs/](./docs).

## Status

| Area | State |
|---|---|
| API automation (AE-03, 05, 06, 07, 08, 10, 22, 23) | Done: 19 tests, all 14 published APIs verified live |
| UI/API consistency (AE-24) | Done |
| UI automation (AE-01 to AE-04, AE-06 to AE-21) | Done: 25 tests, 20 scenario IDs, 8 negative/edge tests |
| Flagship purchase journey (AE-15, with AE-16 and AE-17 steps) | Done |
| Last full run (2026-11-24 10:20 UTC, pre-push validation) | **41 passed, 4 failed, 0 flaky: UNRESOLVED.** Failures: AE-14, AE-07 "top" (UI), AE-15 flagship, AE-16. Evidence at the time pointed to site instability (HTTP 520 on `/searchProduct`, HTTP 503 retries on several pages, missing modals/headings), but the cause is not confirmed. The earlier run the same day was 45/45 and the smoke subset passed 3 times (8/8). See `docs/traceability-matrix.md` section 7. |
| CI (PR, manual, 05:00 Asia/Karachi), RCA tooling, fault injections, skills/agents | Not started (scaffold workflow is still the Playwright default) |

## Setup

```powershell
npm ci
npx playwright install chromium
copy .env.example .env   # optional; defaults work without it
```

Node.js 22 required.

## Commands

| Command | Purpose |
|---|---|
| `npm run typecheck` | TypeScript check |
| `npm test` | All projects |
| `npm run test:api` | API tests only (no browser) |
| `npm run test:ui` | UI tests (Chromium) |
| `npx playwright test --project=integration` | UI + API consistency |
| `npm run test:smoke` | Tests tagged `@smoke` |
| `npm run report` | Open the HTML report |

Tags on every test: scenario ID (`@AE-07`), risk (`@P0`), layer (`@api`, `@ui`, `@integration`), `@negative`, `@smoke`. Titles start with `[AE-xx][Pn]`.

Output (gitignored, in `reports/`): `html/`, `playwright-results.json`, `junit.xml`, `cleanup-log.jsonl`. Traces, screenshots and video for failures are in `test-results/`.

## Design notes

- **API client** ([src/api/client.ts](./src/api/client.ts)) uses Playwright `APIRequestContext`; every response is validated with Zod ([src/api/schemas.ts](./src/api/schemas.ts)).
- **Both layers are asserted.** The site returns HTTP 200 for documented cases and puts the real status in the body `responseCode` ([expectBusinessResponse](./src/utils/apiAssertions.ts)).
- **Fixtures** ([src/fixtures/api.fixture.ts](./src/fixtures/api.fixture.ts)): `api` client and `accounts` (unique synthetic account per test, always deleted in teardown, outcome in `reports/cleanup-log.jsonl`). No shared accounts, so parallel workers are safe.
- **Live data:** products and prices are read from the API at test time, never hardcoded.
- **Site load handling:** the site sometimes answers HTTP 503 "heavy load". Reads and idempotent calls retry up to 2–3 times with backoff; each retry is annotated in the report. Account creation is never retried.
- **Ad scripts alter the page DOM** (Google `google-anno` nodes inside product names). UI tests block ad hosts ([src/fixtures/ui.fixture.ts](./src/fixtures/ui.fixture.ts)); the AE-24 integration test does not, so its page object still strips injected nodes. See `docs/assumptions-log.md` V-39.
- **Page objects** are in `src/pages/` and reached through one `app` fixture. Tests assert business values (names, prices, totals, address fields, invoice text), not just visibility.
- **Script-bound clicks:** add-to-cart, "Proceed To Checkout", cart delete and the category accordion do nothing if clicked before the page has loaded, so page objects wait for the `load` state first (V-48). Navigation retries only on the site's HTTP 503 and annotates each retry.
- **UI accounts:** `accounts.create()` (API) for most tests; `accounts.prepare()` for UI registration. Teardown always deletes through the API, so failed tests leave no account behind.
- Defaults are low-traffic: 2 workers locally, 1 in CI, 0 retries locally, 1 in CI (override with `WORKERS`, `RETRIES`).

## Limitations (current)

- Up to 3 disposable accounts from exploration and early runs may remain on the site (`docs/assumptions-log.md` section 5).
- Not automated: TC 7, 25, 26 and the TC 15/16 order variants; no behaviour is asserted for quantity 0, negative or non-numeric.
- AE-14 (cart persists after login) is asserted for a clean session only; one earlier exploration showed an empty cart after a failed login and failed signup in the same session (V-49, unexplained).
- Only Chromium is configured. No secrets are required; an AI provider for CI RCA is not chosen yet.
