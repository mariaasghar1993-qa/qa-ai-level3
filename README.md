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
| Last full run (2026-11-30 05:58 UTC, baseline) | **44 passed, 1 failed, 0 flaky.** The failure is AE-15, with `POST /payment → 503` in its trace. The 24 Nov run (41/4) is recorded in `docs/traceability-matrix.md` section 7. Both are classified by the RCA tool as ENVIRONMENT_OR_NETWORK, **pending human review** (no isolated re-run yet). |
| RCA tooling (`tools/rca/`) | Collector, redaction, rule-based classifier with alternatives/uncertainty/verification, Markdown/JSON report, audit log, policy-bounded re-run, human review command, proposal generator with write guard; 116 unit tests pass (including checks that skills, agents, docs and the CI workflow match the code). Model-free only. **Confidence values are heuristic scores, not calibrated probabilities.** |
| Skills, agents, architecture, AI policy (step 3D) | Done: `skills/` (4 files), `agents/` (orchestrator + 6 role files), `docs/architecture.md` (diagram), `docs/ai-policy.md`, `docs/rca-schema.json`. Roles are instruction contracts; test design and authoring are human-invoked assistant workflows, not automated services. |
| Human-invoked AI step (3E) | Done and tested: `rca:prompt` → Copilot chat → `rca:ai-import` (validated, UNREVIEWED, never changes the classification). One real run on the archived 24 Nov failures is recorded as AI-019. The provider adapter is **disabled** (no approved provider; mock only with `RCA_ALLOW_MOCK=1`), so **there is no automated or CI AI call**. |
| CI workflow (3F) | **Defined, statically checked, and run on GitHub as push runs** (#2: caught a real Linux-only bug; #3: green, 8/8 smoke on a runner, artifact uploaded; URLs in `docs/submission-pack.md`). `.github/workflows/playwright.yml`: triggers PR, manual (suite smoke/full), cron `0 0 * * *` (= 05:00 Asia/Karachi) and pushes to `feat/**` (docs-only pushes skipped); read-only token; `checks` job (typecheck + RCA unit tests) and `site-tests` job (Playwright, then RCA stages with `if: always()` and `continue-on-error`, job summary, artifact upload). The AI step records a skip because no provider is approved. **No PR, manual or scheduled run exists yet.** See V-63, V-64, V-71 and A-16, A-17. |
| Fault injections FI-01 and FI-02 (3G) | **Both run, classified and documented** in `docs/fault-injection.md`: FI-01 (script fault) → `TEST_SCRIPT_DEFECT` 0.85 with the changed commit located, repair validated; FI-02 (route-interception 503) → `ENVIRONMENT_OR_NETWORK`, test-controlled, `PRODUCT_DEFECT` ruled out. **The FI-01 branch flow ran in a sandbox clone because no commit was approved yet.** The human decisions on both RCA records are **pending**. FI-03 was not done. |
| Smoke stability (3G) | Three consecutive recorded runs: **8/8, 7 + 1 flaky, 8/8** (AE-11 passed on retry after a site 503; every failed attempt triaged, V-66). Not three clean runs. |
| Latest full run (2026-11-30, CI settings) | **47 tests: 46 passed first time, 0 failed, 1 flaky** (AE-16, site 503 on `POST /login`, passed on retry), 360 s. |
| Quality scorecard (3G) | `npm run scorecard` → `docs/quality-scorecard.md`: computed from recorded runs; RCA accuracy 2/2 on the two injected faults only. |
| Submission pack and demo (3G, Phase 4) | `docs/submission-pack.md` (status, mandatory gates, gaps), `docs/evidence-index.md` (requirement → evidence), `docs/demo-guide.md` (10-minute outline, 20-minute run-sheet, Q and A). |
| Phase 4 status | **COMPLETE for everything possible in this environment** (2026-12-01). Open and not claimed: human decisions on the two FI RCA records and the FI-01 patch (recorded as `pending`); the controlled-repair PR (branches `fi/01-script-fault` and `fix/rca-t-5a5c24e4` are pushed, compare link in `docs/evidence/fault-injection/fi-01/pr-draft.md`); PR, manual and scheduled workflow runs. Details: `docs/submission-pack.md` sections 0 and 5. Not done by choice: FI-03 (stretch), a CI AI provider (none approved), a linter. |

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
| `npm run test:smoke` | The `@smoke` subset of the API and UI projects (same as the pull-request job, 8 tests) |
| `npx playwright test --project=fi` | The two fault-injection targets. They pass in their normal state; set `$env:FI_FAULT='network'` to apply the FI-02 network fault (use `$env:WORKERS=1; $env:RETRIES=0` so a retry cannot hide it) |
| `npx tsx tools/scorecard/record-run-cli.ts --label <name>` | Store a small summary of the last run in `docs/evidence/runs/` (needs the JSON report: **do not** pass `--reporter=...`, it replaces the JSON reporter) |
| `npm run scorecard` | Regenerate `docs/quality-scorecard.md` and `docs/evidence/scorecard.json` |
| `npm run report` | Open the HTML report |
| `npm run test:rca` | Unit tests of the RCA tooling (no browser, no site traffic) |
| `npm run rca:collect` | Build the redacted evidence bundle `reports/rca/bundle.json` from the last run (run it **right after** the tests: the next Playwright run empties `test-results/`) |
| `npm run rca:analyze` | Classify the bundle with the rules → `reports/rca/rca.json`, `rca.md`, `audit.jsonl` (no API key needed) |
| `npm run rca:all` | Collect, then analyze |
| `npm run rca:schema` | Regenerate `docs/rca-schema.json` from the Zod schemas (a unit test fails if it drifts) |
| `npm run rca:rerun` | Bounded isolated re-run (max 2 attempts per test, 4 in total, only when the site health check passes) of eligible failures with fresh test data. **Checkout/payment scenarios are never re-run automatically** (`config/rca-policy.json`, decision H-14). Results go to `reports/rca/rerun.json`; run `rca:analyze` again to merge them |
| `npm run rca:review -- --id <rcaId> --decision APPROVED\|REJECTED\|CHANGES_REQUESTED --reviewer "<name>" --note "<why>"` | Record a **human** decision. Automated-looking reviewer names, unknown ids and empty notes are refused |
| `npm run rca:prompt` | Build the redacted AI prompt `reports/rca/ai/prompt.md` (max 5 failures, evidence wrapped as untrusted data). Nothing is sent anywhere |
| `npm run rca:ai-import -- --response <file> --model "<name>" --by "<human>"` | Validate an answer pasted from Copilot chat and attach it as an UNREVIEWED hypothesis. Rejects invented evidence ids, over-confidence, weakening advice and secret-like text |
| `npm run rca:ai` | Provider adapter. Records a skip unless a provider is approved (none is) |
| `npm run rca:propose` | Write repair-proposal briefs to `reports/rca/proposals/` (text only, guarded: cannot write into `src/`, `tests/`, `config/` etc.; nothing is applied) |

Both RCA stages accept `--out <dir>`; `rca:collect` also takes `--report`, `--results-dir`, `--cleanup-log`, `--baseline <rev>` (a known-good revision, enables git code-change evidence) and `--repo`.

**PowerShell note:** `npm run <script> -- --flag` loses the flags in Windows PowerShell. Write `npm run <script> '--' --flag value` or call `npx tsx tools/...` directly (V-70).

Use `--report`, `--results-dir` and `--cleanup-log` to analyse an archived run.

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
