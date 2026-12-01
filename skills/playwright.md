# Skill: playwright

Rules for writing and reviewing Playwright/TypeScript in this repository. Used by the *automation authoring agent* and by reviewers. The code in `src/` and `tests/` is the reference implementation of these rules.

## Locator policy

1. Prefer accessible locators: `getByRole`, `getByLabel`, `getByText`, `getByPlaceholder`.
2. Then stable attributes. This site marks hooks with `data-qa`, so `getByTestId()` is configured to read `data-qa` (`playwright.config.ts`).
3. CSS classes or ids only when nothing better exists. **Explain every exception in a comment** (for example `.features_items .productinfo`, no role or test id exists).
4. Never use positional selectors (`nth`) unless the order is the thing being tested.
5. Page objects (`src/pages/`) own all locators; tests contain no raw selectors.

## Synchronisation

- No fixed sleeps (`waitForTimeout`) and no blanket `force: true` clicks.
- Wait on a condition: web-first assertions (`expect(locator).toBeVisible()`), `waitForResponse`, `waitForEvent('download')`.
- Known site behaviour (observed, `docs/assumptions-log.md`): add-to-cart, "Proceed To Checkout", cart delete and the category accordion are script-bound, so page objects wait for the `load` state before clicking (V-48). The contact form `confirm` dialog must be handled while the click is pending (V-52).
- Do not increase a timeout without evidence. Do not remove or weaken an assertion to make a test pass.

## Assertions

- Assert values, not just visibility: names, unit prices, quantity x price, grand totals, address fields (field by field against the fixture), downloaded file content.
- Success texts exist hidden in the DOM before any action (V-33): assert `toBeHidden()` before and `toBeVisible()` after.
- Every test title starts `[AE-nn][Pn]` and carries tags (`@AE-nn`, `@Pn`, layer, `@smoke`, `@negative`).
- Boundary cases assert only behaviour the site officially supports; record the oracle in the test comment.

## Fixtures and isolation

- One unique synthetic account per test (`accounts.create()` via API, or `accounts.prepare()` for UI registration). No shared mutable account, so parallel workers are safe.
- Teardown always deletes the account through the API and logs the outcome (`reports/cleanup-log.jsonl`), including after failures.
- Read products and prices from the live API at test time; never hard-code them.
- Payment uses invented dummy values only. No real card data, no personal data, no secrets in code, traces, prompts or reports.

## API patterns

- Use Playwright `APIRequestContext` through `src/api/client.ts`; validate every body with the Zod schemas.
- The site returns HTTP 200 for documented cases and puts the real status in the body `responseCode` (V-04 to V-15). **Assert both** (`expectBusinessResponse`).
- Retry only the site's HTTP 503 "heavy load" answer, only for reads and idempotent calls, with backoff, and annotate each retry (`site-503-retry`). Never retry account creation or payment.

## Tracing and evidence

- Config keeps trace, screenshot and video on failure. JSON, JUnit and HTML reports are written to `reports/`.
- Evidence is perishable: the next Playwright run empties `test-results/`. Run `npm run rca:collect` right after a run (V-59).

## Public-site etiquette

Low parallelism (2 workers locally, 1 in CI), restrained retries, no load generation, no security probing, no bypassing anti-bot controls.

## Code review checklist (authoring agent output must pass all)

- [ ] `npm run typecheck` passes
- [ ] The affected tests pass in isolation, and the neighbouring tests still pass
- [ ] Locator order of preference followed; exceptions explained
- [ ] No fixed sleep, no force click, no `test.only`, no skipped test
- [ ] No assertion removed or loosened; no timeout raised without evidence
- [ ] Unique data per test; cleanup in teardown; dummy payment only
- [ ] Scenario id and risk in the title and tags; traceability matrix updated
- [ ] Passes `skills/review.md`
