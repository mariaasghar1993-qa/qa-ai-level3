# Submission pack: index, mandatory gates and gaps

Written 2026-11-30, updated 2026-12-01 (Phase 4). Every claim below points to a file or a GitHub URL; where something is **not** done it says so. The Phase 3 and 4 work is committed and pushed to `feat/api-ui-automation` (head `4198788` at the time of the CI runs below); `main` is untouched. The requirement-by-requirement mapping is in `docs/evidence-index.md`; the defence material is in `docs/demo-guide.md`.

## 0. Phase 4 status (2026-12-01)

### Final state (10:28 UTC, verified against GitHub)

**The assignment is ready for submission, with documented exceptions.** Everything that can be built and verified without a human is done and was re-verified on GitHub. These are **not** done and are not claimed:

| Item | State |
|---|---|
| Human decisions on the two FI RCA records and the FI-01 patch | **Pending.** Recorded as `pending`; not filled in on anyone's behalf |
| Reviewer approval of PR #1 (FI-01 repair) | **Pending.** PR open, deliberately not merged, no CI checks by design (its base is `fi/01-script-fault`, and the pull-request trigger only covers `main`/`master`) |
| Merge of PR #2 | **Not merged** (needs your authorization) |
| Scheduled 05:00 PKT run | **Never executed.** Cron `0 0 * * *` is configured and tested, but schedules only fire from the default branch, where the new workflow is not yet |
| Manual `workflow_dispatch` run | **Never executed.** `main` still holds the old scaffold without `workflow_dispatch`; the button needs the new file on `main` |
| Two more engineer challenges in the AI log | 3 of 5 recorded |

**Pull requests (opened by the engineer; both open, neither merged):**

| PR | From → into | State | Checks |
|---|---|---|---|
| [#1](https://github.com/mariaasghar1993-qa/qa-ai-level3/pull/1) FI-01 repair | `fix/rca-t-5a5c24e4` → `fi/01-script-fault` | open | none (expected) |
| [#2](https://github.com/mariaasghar1993-qa/qa-ai-level3/pull/2) feature branch | `feat/api-ui-automation` → `main` | open | run #4: both jobs **success** |

**GitHub workflow runs ("QA pipeline"):**

| Run | Event | Commit | Result |
|---|---|---|---|
| [#2](https://github.com/mariaasghar1993-qa/qa-ai-level3/actions/runs/46622947842) | push | `e1de21b` | `checks` failed (Linux-only redaction bug found, V-71); `site-tests` success |
| [#3](https://github.com/mariaasghar1993-qa/qa-ai-level3/actions/runs/46623611686) | push | `4198788` | success; artifact `qa-report-46623611686` |
| [#4](https://github.com/mariaasghar1993-qa/qa-ai-level3/actions/runs/46626155483) | **pull_request** (PR #2) | `6e28c58` | **success**: type check + 116 RCA tests; 8/8 smoke in 18.1 s; `rca:collect` NO_FAILURES with `RCA_BASELINE` = the PR base commit; `rca:analyze` ran; the **AI step was skipped on the pull request** (secret isolation working); artifact `qa-report-46626155483` (515 KB, 8 files) |

Run #4 is the pull-request run required by the assignment; there is still no manual or scheduled run. All three smoke passes on GitHub-hosted runners show the site is reachable from them (A-16, three observations).

*Earlier status text (10:20 UTC), kept for history and superseded by the final state above:*

**Phase 4: COMPLETE for everything that can be completed in this environment (2026-12-01).** Three items stay open and are **not** presented as done: (1) the human decisions on the two fault-injection RCA records and on the FI-01 patch (they cannot be recorded on your behalf; the records show `pending`), (2) the controlled-repair pull request, the pull-request run and a manual dispatch run (no GitHub write or dispatch tool is available here; branches are pushed and a compare link is ready), and (3) the scheduled 05:00 run, which only fires from the default branch. Section 5 lists them.

**Real GitHub evidence (push runs on `feat/api-ui-automation`, workflow "QA pipeline"):**

| Run | Commit | Result | URL |
|---|---|---|---|
| #2 (push) | `e1de21b` | `site-tests` job **success** (8/8 smoke on a runner, RCA stages ran, artifact uploaded). The `checks` job **failed**: `npm run test:rca` caught a real Linux-only bug (a home-like path left unredacted in the new `codeChange.file` field when a Windows-style path appears on Linux) | https://github.com/mariaasghar1993-qa/qa-ai-level3/actions/runs/46622947842 |
| #3 (push) | `4198788` | **Both jobs success**: type check + 116 RCA tests; 8 smoke tests passed in 15.5 s; `rca:collect` NO_FAILURES; AI step skipped (no provider); artifact `qa-report-46623611686` (214 KB, 8 files) | https://github.com/mariaasghar1993-qa/qa-ai-level3/actions/runs/46623611686 |

These are **push** runs, not pull-request, manual or scheduled runs. They show that the site is reachable from a GitHub-hosted runner (A-16, one observation) and that the always-run RCA stage and artifact capture work on GitHub.

**Re-check on 2026-12-01 10:20 UTC (superseded: PRs #1 and #2 were opened afterwards by the engineer):** `list_pull_requests` returned **0 pull requests**; the workflow-run list still shows only runs #1 to #3 (no `pull_request`, `workflow_dispatch` or `schedule` event). The available GitHub tools are read-only, so the PR and the manual run could **not** be created from here; I did not use the stored credential to call the API directly. Two verified facts that affect the next steps: (a) the cron in the pushed workflow is `0 0 * * *` (= 05:00 Asia/Karachi, PKT has no daylight saving); (b) GitHub's registered workflow on `main` is still the old scaffold ("Playwright Tests") **without `workflow_dispatch`**, so the "Run workflow" button for the new pipeline, and the schedule, only become available once the new file is on `main` (not merged: it needs your authorization). A pull request from `feat/api-ui-automation` into `main` would run the new workflow from the PR's merge ref, so opening that PR is the way to get a PR run without merging.

| Phase 4 task | Outcome |
|---|---|
| Hardening | Type check clean, 116 RCA unit tests pass, workflow lints clean (actionlint), Phase 1 and 2 test files untouched, no secrets or `.env` in the changes, no stray files. No critical defect found. Disclosed: one bounded retry backoff in `src/api/client.ts`; no linter configured |
| Stability evidence | **Reused**, no new runs. Recorded smoke runs 8/8, 7 + 1 flaky, 8/8 (`docs/evidence/runs/smoke-*.json`). The flaky AE-11 is triaged with an RCA record and V-66: `GET /view_cart → 503` and the site's own overload page; it passed on retry. This satisfies the assignment's alternative wording "document and triage every failure"; it is not three clean runs. Extra runs were not made: they would add site load and would not change the result into a clean one by design |
| Controlled repair | FI-01 repair evidence is sufficient as the **technical** demonstration: fails before, passes after, `repair.patch` verified to apply byte-exact, RCA and AI hypothesis recorded. The real branches `fi/01-script-fault` (`9357fdf`) and `fix/rca-t-5a5c24e4` (`7d2c16a`) are pushed and the PR draft is final (`docs/evidence/fault-injection/fi-01/pr-draft.md`, with the compare link). The PR itself was **not** opened (no GitHub write tool) |
| Final scorecard | `docs/quality-scorecard.md` now has a "measured or not" table: pass rate, flaky rate, duration and RCA accuracy measured; time to triage and maintenance effort only partly; cost, latency, trends and GitHub-run metrics not measured |
| Defence pack | `docs/demo-guide.md`: 10-minute outline, 20-minute run-sheet, commands, evaluator tasks, extended Q and A |
| Submission documentation | this file and `docs/evidence-index.md` |

## 1. Mandatory gates (assignment section 16)

| Gate | Status | Evidence | Honest note |
|---|---|---|---|
| Reproducible working repo | Met | `README.md`, full run `docs/evidence/runs/full-1.json`, and two GitHub-hosted runs from a clean checkout (run #3: install, type check, tests, smoke all green) | The full suite has not been run on GitHub; only the smoke subset |
| At least 18 passing UI cases | Met | 20 scenario ids in 25 UI tests, 8 negative/edge; `docs/traceability-matrix.md` sections 6 to 7; latest full run 46 passed + 1 passed on retry, 0 failed | Site 503s cause occasional retries (V-66, V-67, V-68) |
| At least 8 API assertions | Met | 19 API tests, all 14 published APIs checked live; `docs/traceability-matrix.md` section 6 | The site answers HTTP 200 for documented cases and puts the status in the body; both layers are asserted (V-04) |
| Working CI artifact capture | **Met (push and pull-request runs)** | Run #3 uploaded `qa-report-46623611686` (214 KB); run #4 (PR #2) uploaded `qa-report-46626155483` (515 KB); `.github/workflows/playwright.yml`; `tests/rca/workflow.ci.spec.ts` | Captured on a push run; no PR, manual or scheduled run exists yet. The scheduled trigger needs the file on the default branch (A-17). Failure handling is shown by run #2 (a failing job did not hide or change the other job) |
| Two properly labelled fault-injection RCAs | Met; human decision pending | `docs/fault-injection.md`, `docs/evidence/fault-injection/` | Real branches pushed for FI-01; test runs recorded in the sandbox rehearsal. FI-03 not done |
| One human-reviewed patch validation | **Not yet met** | FI-01 patch validated technically (test passes, `+1/-1`, `repair.patch` applies byte-exact); PR draft prepared (`fi-01/pr-draft.md`) | The human review is pending: you must record it with `rca:review` (command in `docs/fault-injection.md`) |
| Demonstration of prompt/skill and security controls | Ready to demonstrate | `docs/demo-guide.md`, `skills/`, `agents/`, `docs/ai-policy.md`, `tests/rca/ai.spec.ts` | Controls are tested; there is no live model in CI |

Also required: three consecutive smoke runs without unexplained failures, or every failure documented and triaged. Result: 8/8, 7 + 1 flaky, 8/8; the flaky AE-11 is triaged to a site 503 (V-66). That satisfies the "documented and triaged" wording, not a clean three-in-a-row.

## 2. Required submission pack (assignment section 14)

| Item | Where | State |
|---|---|---|
| Repository URL, commit history, README (setup, npm commands, test tags, local/CI configuration, limitations) | `README.md`; GitHub `mariaasghar1993-qa/qa-ai-level3`, branches `feat/api-ui-automation`, `fi/01-script-fault`, `fix/rca-t-5a5c24e4` | Pushed; `main` untouched; PRs #1 and #2 open, not merged |
| Test strategy: risk matrix, assumptions, scope, 24-scenario catalogue, prioritization, traceability, coverage gaps | `docs/test-strategy.md`, `docs/traceability-matrix.md`, `docs/assumptions-log.md` | Done; coverage gaps listed in the matrix |
| Architecture diagram | `docs/architecture.md` (Mermaid; planned parts are marked) | Done |
| Executable tests, config, fixtures, deterministic data generation, cleanup evidence | `tests/`, `src/`, `playwright.config.ts`, `reports/cleanup-log.jsonl` (local), residual-account ledger in `docs/assumptions-log.md` section 5 | Done. Up to 3 disposable accounts may remain on the site (ledger); the earlier cleanup logs were overwritten |
| CI evidence: a PR run, a scheduled/manual run, artifacts and failure handling | Workflow definition and static checks; push runs #2, #3 and pull-request run #4 (see section 0) | **Available:** a pull-request run (#4, success) and two push runs, with artifacts and failure handling (run #2). **No manual run and no scheduled run** exist. Per the assignment, the `workflow_dispatch` input and the schedule definition are shown instead |
| AI artifacts: prompts and skill files, model/tool choice, sanitized transcripts, human interventions, cost/latency if available | `skills/`, `agents/`, `docs/ai-policy.md`, `docs/ai-interaction-log.md`, `docs/evidence/fault-injection/*/ai/prompt.md` and `response.json` | Done. Cost and latency were **not recorded** (no usage data is exposed). The log holds 3 of the 5 required engineer challenges (AI-001, AI-017, AI-021); two more must come from your review |
| RCA package: JSON schema, 2 injected-failure reports, one normal-run summary, alternatives and confidence | `docs/rca-schema.json`, `docs/evidence/fault-injection/fi-01`, `fi-02`, `docs/evidence/rca-samples/smoke-1` (normal run, no failures), `smoke-2` and `full-1` (flaky runs) | Done |
| Quality scorecard | `docs/quality-scorecard.md`, `docs/evidence/scorecard.json` | Done; maintenance effort and human triage time are only partly measurable (stated in the file) |
| Final presentation (10 min) and live defense (20 min) | `docs/demo-guide.md` | Script prepared; the presentation itself is yours |

## 3. What was implemented versus planned (summary)

**Implemented and tested:** API client, fixtures and 19 API tests; 25 UI tests with page objects and the flagship purchase; UI/API consistency test; RCA collector, redaction, classifier with alternatives and uncertainty, git code-change evidence, test-controlled-fault rule, bounded re-run with policy, human review, proposal generator with write guard, audit log, human-invoked AI step with a validator; scorecard generator; skills and agent contracts; CI workflow definition; 116 unit tests for the tooling.

**Planned or not possible yet:** a GitHub Actions run; a live or CI model call (no provider is approved and `APPROVED_PROVIDERS` is empty); FI-03; replaying FI-01 on a real branch; measuring human triage time and long-term maintenance effort.

## 4. Gaps and limitations (final)

1. **No manual or scheduled run.** A pull-request run (#4) and two push runs exist. Runners reached the site in all three smoke passes (A-16); the scheduled trigger fires only from the default branch (A-17).
2. **The site is unstable** (V-68): about 2 to 3 percent of tests need a retry; without the CI retry these would be red runs. Retries mask, but do not hide, the failure: each is classified.
3. **Boundaries the site does not document are not proven** (quantity 0, negative, non-numeric); AE-14 is asserted for a clean session only (V-49).
4. **AE-17 (invoice) is a step inside the flagship**, not its own test.
5. **Unknown:** whether a failed `POST /payment` creates an order (V-62); the true number of leftover disposable accounts.
6. **RCA scores are uncalibrated heuristics.** Accuracy is 2/2 on two injected faults whose answer the author knew; it says nothing about unseen failures. The AI hypotheses agree with the rules and add uncertainty, not new facts.
7. **The FI-01 test runs (failing and passing) come from the sandbox rehearsal**; the real branches carry identical file content (verified by an empty diff) but were not re-run. The "human decision" fields for both fault injections are empty.
8. **No approved AI provider:** the only AI step is human-invoked through Copilot chat.
9. **Not measured:** cost, latency, throughput at scale.
10. The assignment reference skeleton in section 11 was not copied; the workflow was written for this project and checked with actionlint.

## 5. Your remaining actions (cannot be done by the assistant)

**Open items (cannot be completed from this environment, and not claimed):**

1. **Human decisions** on the two FI RCA records and the FI-01 patch. They are recorded as `pending` and are not filled in on your behalf; the command is in `docs/fault-injection.md` (one line per record).
2. **Manual and scheduled runs.** The pull-request run now exists (PR #2, run #4). A manual "Run workflow" and the schedule need the new workflow file on `main` (the registered one has no `workflow_dispatch`), i.e. a merge that needs your authorization. Add the run URLs here afterwards.
3. **Approval of PR #1** (controlled repair) by a named reviewer, and the matching `rca:review` decision. PR #1 is open and must not be merged into `main`.

**Also needed:** two more genuine engineer challenges in the AI log (3 of 5 recorded); rehearse the demo with `docs/demo-guide.md`.
