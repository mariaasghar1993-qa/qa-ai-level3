# Evidence index: assignment requirement → implementation → evidence

Section numbers follow the assignment (v1.0, issued 18 November 2026). Status words: **Met** = implemented and verified; **Met locally** = verified only on this machine; **Partial**; **Open** = needs your action; **Not done**. No scores are claimed. The index was prepared on 2026-12-01 and updated the same day after the push; the work is committed on `feat/api-ui-automation` and the CI evidence is in `docs/submission-pack.md` section 0.

## Section 2: outcomes and acceptance gates

| Requirement | Implementation | Evidence | Status |
|---|---|---|---|
| Functioning Git repository, repeatable local and CI execution | `README.md`, `package.json`, `playwright.config.ts`, `.github/workflows/playwright.yml` | Full run `docs/evidence/runs/full-1.json`; CI-equivalent local runs V-63, V-66, V-67 | **Met**: two GitHub-hosted push runs (#2, #3) install, type-check and test from a clean checkout; the full suite ran locally |
| At least 18 UI scenarios in six areas, 6 negative/edge, 8 API checks | `tests/ui/*`, `tests/api/*` | `docs/traceability-matrix.md` sections 5 to 7: 20 scenario ids / 25 UI tests, 8 negative/edge; 19 API tests | **Met** |
| Traceability, risk prioritization, assertions beyond page visibility | Matrix and strategy; titles carry `[AE-nn][Pn]`, tags carry id, risk and layer | `docs/test-strategy.md`, `docs/traceability-matrix.md` | **Met** |
| Scheduled CI 05:00 Asia/Karachi and on PRs; per-run RCA artifact even on failure | Cron `0 0 * * *` (= 05:00 PKT), `pull_request`, `workflow_dispatch`; RCA steps `if: always()`; artifact `qa-report-<run id>` | `tests/rca/workflow.ci.spec.ts` (10 tests), actionlint clean, A-17 (schedule needs the default branch) | **Defined, statically verified, and run on GitHub**: pull-request run #4 (PR #2) green with artifact `qa-report-46626155483`, plus push runs #2 and #3; **no manual run and no scheduled run yet** (**Open**: both need the workflow on `main`) |
| Two controlled fault injections (one genuine failure classification, one non-product), with evidence and human review | FI-01, FI-02 | `docs/fault-injection.md`, `docs/evidence/fault-injection/` | Run and classified (**Met**); **human review pending** (**Open**) |
| AI-agent design: tool/skill definitions, guardrails, structured RCA, thresholds, audit logs | `skills/`, `agents/`, `docs/ai-policy.md`, `docs/rca-schema.json`, `tools/rca/audit.ts` | `skills/rca.md` (thresholds), `audit.jsonl` in every RCA folder | **Met** (roles are contracts; not all are automated services, H-18) |
| Repeatability: three consecutive smoke runs without unexplained failures, or every failure documented and triaged | `npm run test:smoke` (8 tests: `--project=api --project=ui --grep @smoke`) | `docs/evidence/runs/smoke-1.json` to `smoke-3.json`, `docs/evidence/rca-samples/smoke-2/`, V-66 | **Met in the "documented and triaged" sense**: 8/8, 7 + 1 flaky (AE-11, site 503), 8/8. Not three clean runs |

## Section 3: delivery plan (week 4: hardening and defence)

| Deliverable | Evidence | Status |
|---|---|---|
| Fault injections | `docs/fault-injection.md` | Met (human decisions pending) |
| Controlled repair PR | `docs/evidence/fault-injection/fi-01/repair.patch` (verified), `pr-draft.md`, `fi-01-fixed.json` | **Repair validated; real branches pushed (`9357fdf`, `7d2c16a`); PR [#1](https://github.com/mariaasghar1993-qa/qa-ai-level3/pull/1) open (`fix/rca-t-5a5c24e4` → `fi/01-script-fault`), no CI checks by design, not merged, reviewer approval pending** (**Open**) |
| 3-run stability evidence | rows above | Met as stated |
| Scorecard | `docs/quality-scorecard.md` (section "Required metrics: measured or not") | Met; some metrics partly measured, stated |
| 20-minute live defence | `docs/demo-guide.md` | Prepared; the delivery is yours |

## Section 4: technology and standards

| Requirement | Evidence | Status |
|---|---|---|
| TypeScript, `@playwright/test`, Node 22, GitHub, Actions | `package.json`, `tsconfig.json`, workflow | Met |
| JSON/JUnit + HTML reports; trace viewer | `playwright.config.ts` reporters (`reports/html`, `playwright-results.json`, `junit.xml`); `trace: 'retain-on-failure'` | Met |
| Typed test data and fixtures | `src/utils/testData.ts`, `src/fixtures/`, Zod in `src/api/schemas.ts` | Met |
| Locator policy (role/label/text first; explain exceptions) | `skills/playwright.md`; exceptions commented, for example `src/pages/ProductsPage.ts` | Met |
| No arbitrary sleeps or blanket force clicks | `load`-state waits instead (V-48). A search of `src/` and `tests/` for `waitForTimeout`, `force: true` and `setTimeout` finds **one** hit: the bounded 503 retry backoff in `src/api/client.ts` (1.5 s × attempt, only after an HTTP 503 on a read or idempotent call, decision H-09). It is rate-limit courtesy to the site, not a synchronisation sleep | Met; the backoff is disclosed, not hidden |
| Safe parallelism: isolated users, unique ids, per-worker fixtures, cleanup | `src/fixtures/api.fixture.ts` (account per test, always-cleanup), `src/utils/cleanupLog.ts` | Met; up to 3 residual disposable accounts may remain (ledger, `docs/assumptions-log.md` section 5) |
| No secrets, card or personal data; dummy payment only | `.env.example`, redaction in `tools/rca/redact.ts`, `dummyPayment` in `src/utils/testData.ts`; secret scan of all changes found nothing | Met |
| AI-generated code passes human review, type checks, **linting** and tests | `npm run typecheck`, 116 RCA unit tests, review log | **Partial: no linter or formatter is configured** (listed as optional in the assignment) |
| Untrusted input rule; low load; no exploitation | `tools/rca/ai/` (evidence wrapped as data), 1 worker and 1 retry in CI, no load generation | Met |
| Credentials only via CI secrets | `AI_API_KEY` is passed to one step only, never on pull requests; `APPROVED_PROVIDERS` is empty so no key is used | Met by design; no live AI in CI |

## Sections 5 and 6: scenario catalogue and flagship journey

| Requirement | Evidence | Status |
|---|---|---|
| Matrix with id, priority, feature, steps, data, expected outcome, layer, TC mapping, evidence, status | `docs/traceability-matrix.md` section 1 (all 24 ids) | Met |
| AE-01 to AE-24 automation | UI: AE-01 to AE-04, AE-06 to AE-21; API: AE-03, 05, 06, 07, 08, 10, 22, 23; cross-layer: AE-24 (`tests/integration`) | Met (AE-05 and AE-22 and AE-23 API-only by design); AE-17 is a step inside AE-15 |
| Flagship steps 1 to 10 | `tests/ui/checkout.spec.ts` (`test.step` per step; step map in matrix section 2 and checkpoints in section 3) | Met; AE-15 passed in the latest full run (`full-1.json`, first attempt) |
| Negative/boundary extensions | duplicate signup, invalid credentials, zero-result search, missing search parameter, quantity 10, with intended oracles in `docs/assumptions-log.md` section 3 | Met |

## Sections 7 to 9: architecture, agents, skills

| Requirement | Evidence | Status |
|---|---|---|
| Repository structure | `.github/workflows`, `config/`, `docs/`, `skills/`, `agents/`, `src/{pages,api,fixtures,utils}`, `tests/{ui,api,integration}`, `tools/rca/`, gitignored `reports/` | Met (plus `tests/fault-injection`, `tests/rca`, `tools/scorecard`) |
| Architecture diagram: triggers, inputs, outputs, interfaces, stop conditions | `docs/architecture.md` (Mermaid and stage table) | Met |
| Six mandatory agent responsibilities with human checkpoints | `agents/test-design-agent.md`, `authoring-agent.md`, `execution-orchestrator.md`, `rca-agent.md`, `repair-proposal-agent.md`, `quality-reporting-agent.md` | Contracts Met; automated: RCA stages, scorecard, proposal briefs; human-invoked: test design, authoring, AI hypothesis |
| Skills and orchestrator | `skills/test-design.md`, `playwright.md`, `rca.md`, `review.md`, `agents/orchestrator.md` (skills, tools, handoffs, budgets, retry limits, exit conditions) | Met |
| At least five engineer challenges/corrections logged; approvals recorded | `docs/ai-interaction-log.md` (AI-001, AI-017, AI-021 counted; H-01 to H-21) | **Partial: 3 of 5** (**Open**: two more must come from your own review) |

## Section 10: RCA specification

| Requirement | Evidence | Status |
|---|---|---|
| Eight categories; cite artifacts, rule out alternatives, unverified = UNKNOWN/low | `tools/rca/classify.ts` (alternatives for every other category, thresholds) | Met |
| Stages Detect → Publish | collector (`collect.ts`, `trace.ts`, `git.ts`), correlator and ranker (`classify.ts`), validation (`rerun.ts`), recommend and publish (`report.ts`, `analyze.ts`) | Met |
| Record fields; JSON + Markdown; UNKNOWN cases included | `docs/rca-schema.json`; samples in `docs/evidence/rca-samples/` and `fault-injection/*/rca.{json,md}` | Met |
| "Confidence is a calibrated judgement" | Scores are **uncalibrated heuristics** and labelled so (`confidence_kind`); absent artifacts lower the score automatically | **Deliberate deviation**: calibration needs data that does not exist |
| No full page text, secrets or unredacted logs sent to a model | Prompt cap (5 failures, 8 KB each), redaction, nothing is sent automatically | Met |
| Required: one normal-run summary, two injected-failure reports | `docs/evidence/rca-samples/smoke-1/` (no failures), `fi-01`, `fi-02` | Met |

## Section 11: CI/CD

| Requirement | Evidence | Status |
|---|---|---|
| Schedule + `pull_request` + `workflow_dispatch`; schedule on the default branch | workflow `on:`; A-17 | Defined; the file must reach the default branch for the schedule and the manual button (**Open**): `main` still holds the old scaffold without `workflow_dispatch`; cron verified as `0 0 * * *`; push triggers exist for `feat/**` |
| Collector and RCA with `if: always()`, graceful with missing reports | `continue-on-error` + `if: always()`; CLIs exit 0 with a recorded warning when reports are missing (tested) | Met locally |
| AI/reporting failures cannot hide the test result; secrets unavailable to untrusted PRs | Test step has no `continue-on-error`; `permissions: contents: read`; AI step skipped on PRs; `persist-credentials: false` | Met (static checks) |
| Uploads: reports, traces, RCA artifacts | `qa-report-<run id>` with `reports/` and `test-results/`, 14-day retention | Met (static) |
| Model-free fallback structured summary without an API key | `npm run rca:collect` + `rca:analyze` | Met |

## Sections 12 and 13: fault injection and guardrails

| Requirement | Evidence | Status |
|---|---|---|
| FI-01: change a locator or wrong expected total on a dedicated branch; classify `TEST_SCRIPT_DEFECT`; locate commit; minimal patch; prove pass | `docs/fault-injection.md`, `fi-01/` (RCA, `git-history.txt`, `repair.patch`, run summaries) | Met: rehearsed in a sandbox clone, then replayed on real branches `fi/01-script-fault` (`9357fdf`) and `fix/rca-t-5a5c24e4` (`7d2c16a`); test runs are from the sandbox (identical file content) |
| FI-02: route interception, local only; classify environment or test-controlled; show network evidence; no false product-defect claim | `tests/fault-injection/fi02-network.spec.ts`, `fi-02/` | Met |
| For each: before/after runs, commit IDs, screenshots/trace, AI hypothesis, rebuttal, human decision, final validated fix | same folders | All present **except the human decision (Open)**; rebuttals are assistant-drafted for you to confirm |
| FI-03 (stretch) | none | Not done (optional) |
| No unrestricted shell from site text; agents may not push, merge, alter secrets or delete user data | `tools/rca/rerun.ts` (argument arrays, allowlist), `proposals.ts` write guard, read-only token | Met |
| Sanitized logs and prompts; no abuse of the public site | `redact.ts`, CI concurrency group, low workers | Met |
| Do not "repair" by removing assertions or raising timeouts without evidence | importer rejects such advice; `skills/review.md` | Met |

## Section 14: required submission pack

See `docs/submission-pack.md` for the item-by-item table. Summary of what is open: the GitHub CI run, the commit/push of all Phase 3 and 4 work, the human decisions and the opened PR, two more engineer challenges.

## Section 15: rubric dimensions (evidence only; no points claimed)

| Dimension | Strongest evidence | Honest weak point |
|---|---|---|
| Risk-based design / traceability | `docs/test-strategy.md`, matrix | AE-17 is not a standalone test |
| Playwright architecture / code quality | `src/`, `tests/`, fixtures, page objects | No linter configured |
| UI and API coverage / data integrity | 25 UI + 19 API tests, flagship, cleanup logs | Boundary behaviour the site does not document is not asserted; residual-account uncertainty |
| AI task decomposition and agent design | `skills/`, `agents/`, `docs/ai-policy.md`, validator tests | Several roles are human-invoked workflows; no live CI model |
| AI RCA and classification | alternatives and uncertainty on every record, 2/2 on injected faults, test-controlled-fault rule | Scores uncalibrated; accuracy measured on 2 known faults only |
| CI/CD and report automation | workflow and its 10 static tests | Run on GitHub: pull-request run #4 green (the AI step was skipped on the PR, as designed), push run #3 green, push run #2 red and fixed (a real Linux bug); no manual or scheduled run |
| Reliability, security, governance | secret scan, read-only token, audit logs, validator, write guard | Flaky rate 2.7% from site instability |
| Communication, metrics, defence | `docs/demo-guide.md`, `docs/quality-scorecard.md` | Human triage time and cost not measured |
