# Demo and live-defense guide

Total time: **10 minutes presentation + 20 minutes live defense** (assignment section 14). Commands are for Windows PowerShell. The evaluator tasks in section 17 are undisclosed in advance; section 3 prepares for each type of task using material that already exists.

## 1. Ten-minute presentation (suggested order)

| Min | Show | Where |
|---|---|---|
| 0:00 to 1:00 | Goal, site, scope, what is **not** claimed (no live CI model, no GitHub run yet) | `README.md` status table, `docs/submission-pack.md` section 4 |
| 1:00 to 2:30 | Risk-based strategy, 24 scenarios, traceability | `docs/test-strategy.md`, `docs/traceability-matrix.md` |
| 2:30 to 4:00 | Architecture and the approval gate | `docs/architecture.md` diagram |
| 4:00 to 5:30 | Tests: API client + fixtures, page objects, flagship AE-15 | `tests/api`, `tests/ui/checkout.spec.ts`, `src/` |
| 5:30 to 7:30 | RCA: a real failure, categories, alternatives, uncertainty, why scores are not probabilities | `docs/evidence/rca-samples/smoke-2/rca.md` |
| 7:30 to 9:00 | Fault injections: FI-01 and FI-02, results, limits | `docs/fault-injection.md`, `docs/evidence/fault-injection/` |
| 9:00 to 10:00 | Scorecard, CI design, gaps and next steps | `docs/quality-scorecard.md`, `.github/workflows/playwright.yml` |

## 1b. Results at a glance (all from recorded evidence)

| Area | Result | Source |
|---|---|---|
| API | 19 tests; all 14 published APIs checked live; status asserted at HTTP and body level | `docs/traceability-matrix.md` section 6 |
| UI | 25 tests, 20 scenario ids, 8 negative/edge; flagship purchase AE-15 with invoice and cleanup | matrix section 7 |
| Latest full run (CI settings) | 47 tests: 46 passed first time, 0 failed, 1 flaky (AE-16, site 503) | `docs/evidence/runs/full-1.json` |
| Smoke stability | 8/8, 7 + 1 flaky (AE-11, triaged), 8/8 | `smoke-1..3.json`, V-66 |
| RCA tooling | 116 unit tests, 8 categories, alternatives and uncertainty on every record, heuristic scores | `tools/rca/`, `tests/rca/` |
| Fault injections | FI-01 `TEST_SCRIPT_DEFECT` and FI-02 test-controlled network fault, both classified correctly (2/2) | `docs/fault-injection.md` |
| CI | Defined and statically verified; **no GitHub run exists** | `.github/workflows/playwright.yml`, V-63, V-64 |
| Scorecard | 97.3% first-attempt pass, 2.7% flaky; time to triage and maintenance only partly measured | `docs/quality-scorecard.md` |

## 1c. Twenty-minute live defence run-sheet

| Min | Activity | Prepared material |
|---|---|---|
| 0:00 to 3:00 | Walk the architecture and the approval gate; point to what is planned and what is built | `docs/architecture.md` |
| 3:00 to 6:00 | Show one test end to end: fixture creates a unique account, page objects, assertions with scenario id, cleanup log | `tests/ui/checkout.spec.ts`, `src/fixtures/` |
| 6:00 to 10:00 | Live RCA: run FI-02 with `FI_FAULT=network`, collect, analyze; read evidence, alternatives, uncertainty; then run the control | section 2 commands |
| 10:00 to 14:00 | Evaluator task (undisclosed): change a search term, diagnose a failing assertion, or explain a product versus locator defect | section 3 |
| 14:00 to 17:00 | Show FI-01: the diff, the changed-commit evidence, the screenshot oracle, the patch and the PR draft; state that the human review is yours | `docs/fault-injection.md`, `docs/evidence/fault-injection/fi-01/` |
| 17:00 to 20:00 | Limitations, scale estimate, next steps | `docs/submission-pack.md` section 4 |

**If the site returns 503 during the demo:** say so, show the recorded run summaries and RCA samples (`docs/evidence/`), and run only the unit tests (`npm run test:rca`). Never retry in a loop; that is extra load on a public site.

## 2. Live demo commands (low site traffic)

```powershell
npm run typecheck
npm run test:rca                                   # 116 unit tests, no browser, no site traffic
$env:CI='true'; npm run test:smoke                 # 8 tests, about 1 minute (CI settings)
$env:FI_FAULT='network'; $env:WORKERS=1; $env:RETRIES=0
npx playwright test --project=fi --grep FI-02      # fails by design
Remove-Item Env:FI_FAULT
npx tsx tools/rca/collect-cli.ts                   # redacted evidence bundle
npx tsx tools/rca/analyze-cli.ts                   # rules-based RCA, no model, no API key
Get-Content reports\rca\rca.md
```

## 3. Preparing for the evaluator's live-defense tasks

| Task | How to answer | Evidence |
|---|---|---|
| Change the search term and add a new expectation; show traceability and minimally adapt | Search term and expectations are data in `tests/ui/catalog.spec.ts` and `tests/api/search.spec.ts` (AE-07). Change the term list, run `npx playwright test tests/ui/catalog.spec.ts -g AE-07`, then update the AE-07 row in `docs/traceability-matrix.md` | Matrix section 1 |
| A deliberately failing assertion: evidence-led RCA **before** any code change | Run the test, then `collect-cli` and `analyze-cli`, read evidence, alternatives and uncertainty, and the screenshot. Decide the oracle first (API or unit price × quantity), then change code | FI-01 screenshot oracle in `docs/fault-injection.md` |
| Product defect versus locator defect, with exact artifact citations | A product defect: the site answered normally but a business value is wrong (compare with the API oracle; reproduce in an isolated run twice). A locator defect: strict-mode violation or element not found with a normal page. Cite `rca.json` evidence items and the trace/screenshot paths | `skills/rca.md`; the FI-01 record shows how a changed line is told from a defective product |
| Why a test passes on retry; should it be marked flaky? | It passed after failing, so Playwright reports it flaky. It should be treated as intermittent, recorded and watched, not silently accepted: AE-11 and AE-16 passed on retry after site 503s. The retry is evidence, so the tool does not re-run it again | V-66, V-67, `docs/evidence/rca-samples/smoke-2/`, `full-1/` |
| Prompt-injection text embedded in test data | Evidence is wrapped as untrusted data, the prompt forbids obeying it, a model that obeys is rejected by the validator and nothing is stored; no shell command is ever built from site text | `tests/rca/ai.spec.ts` ("injected text in the page snapshot...", "an assistant that obeys the injected text is rejected...") |
| Run a failed test with AI disabled and still produce a deterministic RCA bundle | The model-free path is the default: `collect-cli` then `analyze-cli`, no key needed. `rca:ai` records a skip without a provider | `tests/rca/ai.spec.ts` ("with no provider the step records a skip..."), the commands above |
| Estimate throughput, cost and false-classification risk across 100 product teams | **Estimates, not measurements.** Rules-based RCA is local CPU: a few seconds per failing run (3 s measured for one failure here). No model cost exists today; a human-invoked model step costs one prompt (about 8 KB per failure, capped at 5 failures per prompt) per failure the human chooses to analyse. The main risk is false classification: scores are uncalibrated, accuracy is measured on 2 injected faults only, and 5xx failures are only provisionally environmental. At scale the controls would be: mandatory human review, a larger labelled set to measure accuracy, per-team policy files, and no automatic repairs. Also: re-runs add load on shared environments, so a budget per run is needed | `docs/ai-policy.md`, `docs/quality-scorecard.md` limits |

## 4. Likely questions and short answers

- **Why Claude Sonnet 5.5 and no API key?** The approved model is the one selected in VS Code through Copilot; no other provider was approved, so no model runs in CI. The human-invoked step is labelled and validated (`docs/ai-policy.md`).
- **How do you stop an AI from changing code?** The tooling cannot write outside `proposals/` and refuses protected folders; patches go through a branch and a reviewer; the workflow token is read-only.
- **Is 0.85 a probability?** No. It is a fixed-rule score (`skills/rca.md`) with no calibration data.
- **What would you do with a real 503 on payment?** Never re-run it automatically (it is unknown whether an order was created, V-62); keep the classification provisional; a human decides how to check the order state.
- **Did the fault injections test the product?** No. They test the RCA process. No real defect was created or claimed.
- **Where is the CI run?** Not yet: it needs a push. Show the workflow, its static checks and the local CI-equivalent runs, and say so.
- **Why is your smoke evidence not three clean runs?** Because the public site returned a 503 during one run. The assignment allows "document and triage every failure": the flaky AE-11 is triaged to `GET /view_cart → 503` with the site's own overload page in the snapshot (`docs/evidence/rca-samples/smoke-2/`). I did not rerun until green.
- **Why does the spec call confidence "calibrated" when yours is not?** Calibration needs labelled data that does not exist here. Claiming it would be false, so the score is a documented heuristic with fixed rules, caps and thresholds, and every record says so.
- **Is the controlled repair a real PR?** Not yet. The repair is validated (test fails before, passes after, patch applies byte-exact), a PR draft and the patch are prepared, and the PR needs a push and a named human reviewer. Nothing was opened without approval.
- **Why was FI-01 done in a sandbox?** No commit was approved at that point. The code, test and RCA tools are the repository's; only the three commit IDs belong to a throw-away repository. The replay steps are in `docs/fault-injection.md`.
- **No linter?** Type checking (`tsc --noEmit`) and executable tests are in place; no ESLint or formatter is configured. The assignment lists lint/format as optional tooling, so this is stated as a gap, not hidden.
- **What would you improve next?** A real GitHub run and PR; labelled failure data to calibrate scores; trend reporting; FI-03 (not done); an approved CI model behind the existing validator.

## 5. Before the demo (checklist)

- [ ] Record the two FI human decisions (`docs/fault-injection.md`).
- [ ] Decide on commit and push; if pushed, trigger a manual run and note the run URL here.
- [ ] Run `npm run typecheck` and `npm run test:rca`.
- [ ] Check the site is up (open the home page) before any live run; if it returns 503, use the recorded evidence instead of running live.
