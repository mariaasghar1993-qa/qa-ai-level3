# Submission pack: index, mandatory gates and gaps

Written 2026-11-30, updated 2026-12-01 (Phase 4). Every claim below points to a file; where something is **not** done it says so. Nothing in this pack has been committed or pushed. The requirement-by-requirement mapping is in `docs/evidence-index.md`; the defence material is in `docs/demo-guide.md`.

## 0. Phase 4 status (2026-12-01)

**Phase 4 deliverables are complete. Three mandatory gates cannot be closed by the assistant and need you** (listed in section 5), so Phase 4 is **not** declared fully COMPLETE here.

| Phase 4 task | Outcome |
|---|---|
| Hardening | Type check clean, 116 RCA unit tests pass, workflow lints clean (actionlint), Phase 1 and 2 test files untouched, no secrets or `.env` in the changes, no stray files. No critical defect found. Disclosed: one bounded retry backoff in `src/api/client.ts`; no linter configured |
| Stability evidence | **Reused**, no new runs. Recorded smoke runs 8/8, 7 + 1 flaky, 8/8 (`docs/evidence/runs/smoke-*.json`). The flaky AE-11 is triaged with an RCA record and V-66: `GET /view_cart → 503` and the site's own overload page; it passed on retry. This satisfies the assignment's alternative wording "document and triage every failure"; it is not three clean runs. Extra runs were not made: they would add site load and would not change the result into a clean one by design |
| Controlled repair | FI-01 repair evidence is sufficient as the **technical** demonstration: fails before, passes after, `repair.patch` verified to apply byte-exact, RCA and AI hypothesis recorded. A **PR draft** is prepared (`docs/evidence/fault-injection/fi-01/pr-draft.md`). The real branch and PR need commits and a push, so they were **not** created |
| Final scorecard | `docs/quality-scorecard.md` now has a "measured or not" table: pass rate, flaky rate, duration and RCA accuracy measured; time to triage and maintenance effort only partly; cost, latency, trends and GitHub-run metrics not measured |
| Defence pack | `docs/demo-guide.md`: 10-minute outline, 20-minute run-sheet, commands, evaluator tasks, extended Q and A |
| Submission documentation | this file and `docs/evidence-index.md` |

## 1. Mandatory gates (assignment section 16)

| Gate | Status | Evidence | Honest note |
|---|---|---|---|
| Reproducible working repo | Met locally | `README.md` (setup and commands), full run `docs/evidence/runs/full-1.json` | Not yet verified from a clean clone on another machine or on GitHub |
| At least 18 passing UI cases | Met | 20 scenario ids in 25 UI tests, 8 negative/edge; `docs/traceability-matrix.md` sections 6 to 7; latest full run 46 passed + 1 passed on retry, 0 failed | Site 503s cause occasional retries (V-66, V-67, V-68) |
| At least 8 API assertions | Met | 19 API tests, all 14 published APIs checked live; `docs/traceability-matrix.md` section 6 | The site answers HTTP 200 for documented cases and puts the status in the body; both layers are asserted (V-04) |
| Working CI artifact capture | **Not yet met on GitHub** | `.github/workflows/playwright.yml`, `tests/rca/workflow.ci.spec.ts`, actionlint clean, local CI-equivalent runs (V-63, V-66, V-67) | The workflow has never run on GitHub. It needs a push (your approval). The scheduled trigger also needs the file on the default branch (A-17) |
| Two properly labelled fault-injection RCAs | Done, awaiting your review | `docs/fault-injection.md`, `docs/evidence/fault-injection/` | FI-01 branch flow ran in a sandbox clone (no commit approved). FI-03 not done |
| One human-reviewed patch validation | **Not yet met** | FI-01 patch validated technically (test passes, `+1/-1`, `repair.patch` applies byte-exact); PR draft prepared (`fi-01/pr-draft.md`) | The human review is pending: you must record it with `rca:review` (command in `docs/fault-injection.md`) |
| Demonstration of prompt/skill and security controls | Ready to demonstrate | `docs/demo-guide.md`, `skills/`, `agents/`, `docs/ai-policy.md`, `tests/rca/ai.spec.ts` | Controls are tested; there is no live model in CI |

Also required: three consecutive smoke runs without unexplained failures, or every failure documented and triaged. Result: 8/8, 7 + 1 flaky, 8/8; the flaky AE-11 is triaged to a site 503 (V-66). That satisfies the "documented and triaged" wording, not a clean three-in-a-row.

## 2. Required submission pack (assignment section 14)

| Item | Where | State |
|---|---|---|
| Repository URL, commit history, README (setup, npm commands, test tags, local/CI configuration, limitations) | `README.md`; GitHub `mariaasghar1993-qa/qa-ai-level3`, branch `feat/api-ui-automation` (last pushed commit `f658704`) | **All Phase 3 work is uncommitted** (your decision pending) |
| Test strategy: risk matrix, assumptions, scope, 24-scenario catalogue, prioritization, traceability, coverage gaps | `docs/test-strategy.md`, `docs/traceability-matrix.md`, `docs/assumptions-log.md` | Done; coverage gaps listed in the matrix |
| Architecture diagram | `docs/architecture.md` (Mermaid; planned parts are marked) | Done |
| Executable tests, config, fixtures, deterministic data generation, cleanup evidence | `tests/`, `src/`, `playwright.config.ts`, `reports/cleanup-log.jsonl` (local), residual-account ledger in `docs/assumptions-log.md` section 5 | Done. Up to 3 disposable accounts may remain on the site (ledger); the earlier cleanup logs were overwritten |
| CI evidence: a PR run, a scheduled/manual run, artifacts and failure handling | Workflow definition and its static checks | **Not available:** no GitHub run exists. Per the assignment, the workflow_dispatch input and the schedule definition can be shown until a run exists |
| AI artifacts: prompts and skill files, model/tool choice, sanitized transcripts, human interventions, cost/latency if available | `skills/`, `agents/`, `docs/ai-policy.md`, `docs/ai-interaction-log.md`, `docs/evidence/fault-injection/*/ai/prompt.md` and `response.json` | Done. Cost and latency were **not recorded** (no usage data is exposed). The log holds 3 of the 5 required engineer challenges (AI-001, AI-017, AI-021); two more must come from your review |
| RCA package: JSON schema, 2 injected-failure reports, one normal-run summary, alternatives and confidence | `docs/rca-schema.json`, `docs/evidence/fault-injection/fi-01`, `fi-02`, `docs/evidence/rca-samples/smoke-1` (normal run, no failures), `smoke-2` and `full-1` (flaky runs) | Done |
| Quality scorecard | `docs/quality-scorecard.md`, `docs/evidence/scorecard.json` | Done; maintenance effort and human triage time are only partly measurable (stated in the file) |
| Final presentation (10 min) and live defense (20 min) | `docs/demo-guide.md` | Script prepared; the presentation itself is yours |

## 3. What was implemented versus planned (summary)

**Implemented and tested:** API client, fixtures and 19 API tests; 25 UI tests with page objects and the flagship purchase; UI/API consistency test; RCA collector, redaction, classifier with alternatives and uncertainty, git code-change evidence, test-controlled-fault rule, bounded re-run with policy, human review, proposal generator with write guard, audit log, human-invoked AI step with a validator; scorecard generator; skills and agent contracts; CI workflow definition; 116 unit tests for the tooling.

**Planned or not possible yet:** a GitHub Actions run; a live or CI model call (no provider is approved and `APPROVED_PROVIDERS` is empty); FI-03; replaying FI-01 on a real branch; measuring human triage time and long-term maintenance effort.

## 4. Gaps and limitations (final)

1. **No GitHub run.** The CI result is unproven until a push; runner IPs might be blocked or challenged by the site's Cloudflare protection (A-16).
2. **The site is unstable** (V-68): about 2 to 3 percent of tests need a retry; without the CI retry these would be red runs. Retries mask, but do not hide, the failure: each is classified.
3. **Boundaries the site does not document are not proven** (quantity 0, negative, non-numeric); AE-14 is asserted for a clean session only (V-49).
4. **AE-17 (invoice) is a step inside the flagship**, not its own test.
5. **Unknown:** whether a failed `POST /payment` creates an order (V-62); the true number of leftover disposable accounts.
6. **RCA scores are uncalibrated heuristics.** Accuracy is 2/2 on two injected faults whose answer the author knew; it says nothing about unseen failures. The AI hypotheses agree with the rules and add uncertainty, not new facts.
7. **FI-01 history is from a sandbox clone**, and the "human decision" fields for both fault injections are empty until you record them.
8. **No approved AI provider:** the only AI step is human-invoked through Copilot chat.
9. **Not measured:** cost, latency, throughput at scale.
10. The assignment reference skeleton in section 11 was not copied; the workflow was written for this project and checked with actionlint.

## 5. Your remaining actions (cannot be done by the assistant)

**The three mandatory gates that stay open until you act:**

1. **Human-reviewed patch validation and the two FI human decisions.** Read `docs/evidence/fault-injection/fi-01/rca.md` and `pr-draft.md`, check the oracle, then record the decisions with the `rca:review` commands in `docs/fault-injection.md`. Update H-21 in `docs/ai-interaction-log.md`.
2. **A real GitHub Actions run.** This needs your decision to commit and push the work (Phases 3 and 4 are uncommitted). After the push, trigger `workflow_dispatch` and open a pull request to get a PR run; merge to the default branch yourself for the schedule to apply. Record the run URLs in this file.
3. **A real controlled-repair PR.** After committing, replay FI-01 on `fi/01-script-fault` and `fix/rca-t-5a5c24e4` (steps in `docs/fault-injection.md`, commands in `pr-draft.md`) and have a named reviewer approve.

**Also needed:** two more genuine engineer challenges in the AI log (3 of 5 recorded); rehearse the demo with `docs/demo-guide.md`.
