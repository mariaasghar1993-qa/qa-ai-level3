# AI Interaction and Human Approval Log

Purpose: assignment sections 9 and 14 require at least five representative prompts/outputs that show how the engineer challenged or corrected AI suggestions, plus recorded human approval decisions, model/tool choice and (if available) cost and latency.
This log is **sanitized**: no secrets, credentials, personal data or card data, and only short excerpts of prompts and outputs. Entries are appended as the work proceeds and are never rewritten to look better.

## 1. Model and tool choice

| Item | Value |
|---|---|
| Development assistant | Claude Sonnet 5.5 via GitHub Copilot in VS Code (stated by the candidate) |
| CI RCA model/provider | **Not yet chosen.** The model-free deterministic fallback is the baseline; an approved provider is added only when its CI integration and credentials are available. Credentials will exist only as CI secrets. |
| MCP servers connected in the session | GitHub (available); Atlassian (connected but **out of scope** for this project and not used) |
| Tools used in Phase 1 | Page fetches; HTTP GET, plus non-mutating POST/PUT/DELETE method-validation requests to documented API endpoints; file creation in `docs/` only |
| Tools explicitly not used | Jira and Confluence tools; any form submission, signup, cart or purchase action |
| Cost / latency | Not available from the session tooling; record when a provider reports it |

## 2. Challenge-and-correction tracker

| Requirement | Target | Recorded so far |
|---|---|---|
| Representative entries where the engineer challenged or corrected AI | 5 or more | **3 engineer-initiated (AI-001, AI-017, AI-021)** of the 5 required. AI-002 to AI-014 and AI-018 to AI-020, AI-022 record AI self-corrections, evidence checks and approvals; they do not count as engineer challenges unless the engineer reviews and records a decision. **Two more are still needed**; they must come from the engineer's real review (for example the FI-01/FI-02 human decisions and rebuttals, H-21), not from the assistant. |

## 3. Interaction entries

### AI-001 · 2026-11-19 · Engineer correction
- **Prompt (excerpt):** "List the tools provided by the connected Atlassian MCP server… do not execute any actions."
- **AI output (excerpt):** Reported that no Atlassian MCP server was connected, after one tool search returned only GitHub tools.
- **Engineer challenge:** The engineer later stated that an IBCOS-provided Atlassian MCP server is connected.
- **Resolution:** The tool catalogue then listed the Atlassian server. The AI withdrew the claim and stated the earlier search did not prove absence.
- **Human decision:** Jira and Confluence are out of scope; no Atlassian tool will be called, and the tools will be excluded from every agent allowlist.
- **Lesson for `skills/review.md`:** A failed search is not proof of absence; verify against the authoritative listing before stating a negative.

### AI-002 · 2026-11-19 · Planning proposal and human approval
- **Prompt (excerpt):** "Act as my Senior QA Architect… Start by giving me the recommended first step and the discovery plan."
- **AI output (excerpt):** Proposed the order: reconnaissance and strategy, API layer, UI suites, flagship, CI, deterministic RCA, AI RCA, fault injections, MCP agent last; flagged that the folder was not a git repository.
- **Human decisions:** Flagship account created through UI during checkout; two-week compression confirmed; RCA provider undecided so the model-free fallback comes first; Phase 0 and Phase 1 approved.

### AI-003 · 2026-11-19 · Assumption corrected by evidence
- **AI hypothesis:** The status codes on the API page might be body fields rather than real HTTP codes (listed as unverified).
- **Check:** Ten non-mutating requests.
- **Outcome:** Every response is HTTP 200 with the documented code inside the JSON `responseCode` (observations V-04 to V-15). Test design changed: every API assertion checks both HTTP status and body code.

### AI-004 · 2026-11-19 · Source inconsistency detected
- **Finding:** Published TC 18 clicks Women > Dress but expects the heading "WOMEN - TOPS PRODUCTS".
- **AI proposal:** Use "heading matches the clicked sub-category" as the oracle (C-01).
- **Status:** Pending engineer confirmation during Phase 1 review.

### AI-005 · 2026-11-19 · Human safety constraint shaped the output
- **Constraint:** Discovery may not submit forms, create accounts, add to cart or purchase.
- **Effect:** Signup account fields, the checkout address block and the invoice format could not be observed. The AI recorded them as assumptions (A-01, A-04, A-08) instead of inventing details, and marked mutating API cases as unverified (A-02).

### AI-006 · 2026-11-20 · AI self-correction through test evidence (locator vs. third-party)
- **AI-written code:** `ProductsPage.cards()` read product names with `allTextContents()`.
- **Failure:** AE-24 failed: UI names contained "…PinkBrowse Clothing" and "Men Â Tshirt".
- **Hypotheses ranked:** (1) product data defect, (2) test locator defect, (3) third-party DOM injection. Raw server HTML was clean, which ruled out (1); the browser DOM showed `google-anno` elements, which confirmed (3).
- **Resolution:** classified as third-party DOM mutation (V-39), not a product defect. The page object now strips injected nodes; assertions were **not** loosened (exact name+price equality is still required).
- **Human decision:** pending review of the fix.

### AI-007 · 2026-11-20 · AI-written tool call failed, then diagnosed
- **Failure:** a spike command to test `updateAccount` returned 405 "email parameter is missing". Cause: the AI's own PowerShell used `Select-Object -Unique`, which removed repeated `-d` flags. Not a site defect; the probe was redone correctly (V-41 records the accidental observation).

### AI-008 · 2026-11-20 · Flakiness diagnosed from evidence, retry added with limits
- **Failure:** intermittent `body is not valid JSON` in API tests, including cleanup. First error text did not show the cause, so the client was changed to report HTTP status and body excerpt.
- **Evidence:** HTTP 503 "heavy load (queue full)" from the site (V-40). Not a script or product defect.
- **Decision:** bounded retries (2, backoff) for reads and idempotent calls only; none for account creation (ambiguity); each retry is annotated in the report. Known limit: two cleanup deletions failed before this fix, so up to two disposable accounts may remain on the site.
- **Human decision:** pending review.

### AI-009 · 2026-11-20 · Closure review found an overclaim in the AI's own documentation
- **Finding:** while verifying the closure checklist, the AI's earlier statement "503 observed in 3 of about 8 runs" was checked against the evidence and was not supported: the HTTP status was captured in only some failing runs, and two earlier failures (AE-24 at `page.goto`; AE-24 "body is not valid JSON") are unattributed.
- **Correction:** `assumptions-log.md` V-40 was rewritten to state exactly what was captured, and section 5 (residual account ledger) was added.
- **Also flagged, not fixed (out of Phase 1 closure scope):** `src/utils/testData.ts` contains `dummyPayment.cardNumber` = a well-known public test card number. The assignment says "invented dummy payment details only"; it is not used yet and should be reviewed before Phase 2. AE-24 waits for the page `load` event, which ad resources slow (12 to 53 s observed).
- **Human decision:** pending.

### AI-010 · 2026-11-24 · Wrong assumption in AI-written test, corrected by evidence
- **AI-written assertion (AE-04):** after a duplicate signup, `expect(page).not.toHaveURL(/\/signup$/)`.
- **Failure:** the page *was* at `/signup`. The AI's own exploration output had already shown this URL and the AI had not applied it.
- **Resolution:** the oracle was changed to what matters (error visible, no "Enter Account Information" form), not loosened to pass (V-44).
- **Human decision:** pending review.

### AI-011 · 2026-11-24 · Genuine site behaviour found by a failing assertion (not a script bug)
- **Failure:** AE-01 compared UI-registered data with the typed fixture; `birth_month` read back as `"6"`, not `"June"`.
- **Hypotheses:** test data error; product defect; two entry points using different representations. The API-created account in Phase 1 read back `"June"`, supporting the third.
- **Resolution:** recorded as V-43, **not** claimed as a product defect; the UI oracle uses the submitted option value. Assertion kept strict on the field.
- **Human decision:** pending: should this be reported to the site owner or ignored?

### AI-012 · 2026-11-24 · Lost clicks diagnosed from evidence, one fix applied to four tests
- **Failures:** AE-09 (accordion link hidden), AE-13 (row not removed), AE-15 (modal never opened), AE-16 (stayed on cart). Reproduced AE-13 3/3 in the test but not in a slower script.
- **Evidence:** DOM snapshot showed "Proceed To Checkout" is `<a class="check_out">` with no `href`; a probe showed the delete link only issues its request when the page's scripts have run.
- **Hypothesis ranking:** (1) click before handlers bound; (2) site 503 (ruled out: no 503 status or annotation); (3) wrong locator (ruled out: the locators resolved and clicked).
- **Fix:** wait for the `load` state before those clicks. No sleeps, no force clicks, assertions unchanged. AE-13 passed 3/3, whole suite 45/45 afterwards. Not proven that `load` is exactly the event the handlers wait for (V-48).
- **Human decision:** pending.

### AI-013 · 2026-11-24 · Deadlock in AI-written dialog handling
- **Failure:** AE-19 timed out at 60 s. The page object awaited `click()` before accepting the `confirm` dialog, but the click only returns after the dialog is handled.
- **Resolution:** start the click, await the dialog, accept it, then await the click (V-52).

### AI-014 · 2026-11-24 · Own mistakes in exploration scripts, one of which left an account behind
- Two exploration scripts failed on AI-side quoting and API misuse (`outerHTML` on a locator; reading a heading before navigation finished). The first run created an account before failing and did not print its email, so that account cannot be removed (V-54). From then on every exploration script printed the address first and deleted it in a `finally` block.
- **Also corrected:** the dummy card number (a famous public test number) was replaced with an invented value, as the assignment requires (flagged in AI-009).

### AI-015 · 2026-11-30 · Phase 3 plan challenged against what is actually available
- **Check:** the AI inspected the environment before proposing an AI step: no `AI_API_KEY`, no `.env`, no provider approval, no `gh`/`copilot` CLI; the Copilot/Anthropic variables belong to the Copilot runtime.
- **Decision proposed and accepted by the engineer (H-12):** model-free RCA is the baseline; the AI step is human-invoked through Copilot chat; a provider adapter is built against a mock and stays disabled. No claim of a live CI AI integration.

### AI-016 · 2026-11-30 · Bugs in AI-written RCA code, found by running it on real evidence
- **Home-path leak:** unresolved attachment paths kept `C:\Users\<name>\…` in the bundle. Found by reading the generated Markdown; fixed and covered by a regression test.
- **Wrong evidence source:** the collector first preferred the original attachment path, which pointed at a *later* run's trace, and the stale-trace guard flagged it (502,633 s apart). Root cause was the AI's path resolution, not the artifacts; fixed to prefer the explicit results directory.
- **Faulty rule:** a recovered 5xx fell into the "assets only" branch and scored 0.5 with a wrong explanation. Found by the AI's own unit test; fixed with separate `activeErrors` / `recoveredErrors`.
- **Process slip:** one source file was rewritten through a PowerShell string replace instead of the edit tool. No content change beyond the intended renames; noted for honesty.
- **Human decision:** pending review.

### AI-017 · 2026-11-30 · Engineer challenge of the AI's RCA output, and AI self-review of the fix
- **Engineer challenge (counts toward the 5 required):** after reviewing the AI's explanation the engineer decided that (1) checkout/payment must not be re-run automatically (risk of duplicate orders after a 5xx), (2) the 5xx classification must stay provisional with PRODUCT_DEFECT retained as an alternative, (3) every record must show alternatives considered and unresolved uncertainty, (4) scores must not be called calibrated probabilities. Each was implemented and tested (policy file, `alternatives`, `unresolved_uncertainty`, `verification`, `confidence_kind`).
- **Gap the AI had itself disclosed beforehand:** records for 3 of 5 failures listed no alternatives, because the code hid zero-score hypotheses. Fixed.
- **Defects found by the AI when reading its own output:** (a) AE-15's recommended action still said "re-run in isolation", contradicting the new policy; (b) the re-run exclusion was listed twice; (c) a double-encoded arrow character in evidence text. All fixed and covered by tests.
- **Real result worth challenging:** a single passing re-run raises the score to the 0.90 cap (0.85 + 0.10 bonus, capped). That is heuristic, not evidence of certainty; the reviewer may want a stricter rule (for example two passes) before the score is shown as high.
- **Human decision:** pending (H-17).

### AI-018 · 2026-11-30 · Step 3D: AI-drafted contracts checked against the code
- **Risk handled:** documents that describe agents can easily over-claim. The skill and agent files state implementation status per role (built / human-invoked workflow / planned) and the AI policy states that no live CI AI integration exists.
- **Guard added:** `tests/rca/docs.spec.ts` fails if the rubric numbers, categories, schema file, role files or the "not implemented" statements drift from the code.
- **Human decision:** H-18 approved (see section 4).

### AI-019 · 2026-11-30 · Step 3E: first human-invoked AI hypothesis, and a gap found by reading the real prompt
- **What happened:** the prompt for the four archived 24 Nov failures was generated, then I (the assistant, Claude Sonnet 5.5 in Copilot chat) wrote the hypotheses and the engineer-invoked import validated them: 4 accepted, 0 rejected.
- **Gap found before answering:** the first prompt lacked the isolated re-run result that the rules had used. I added `loadEffectiveBundle` (merges `rerun.json`) and a regression test. This was found by reading the real prompt, not by a test.
- **Honest limits:** the answer agrees with the rules (ENVIRONMENT_OR_NETWORK, 0.55 to 0.70 as my own judgement, not a probability). It adds uncertainties but no new evidence, so it does not raise confidence. It is UNREVIEWED and the report shows `Human decision: pending`.
- **Not claimed:** no automated or CI AI call exists. The provider adapter is disabled.

### AI-020 · 2026-11-30 · Step 3F: CI workflow written by the assistant, checked by tools, not yet run on GitHub
- **What was produced:** `.github/workflows/playwright.yml` (replaces the Playwright default scaffold), `tests/rca/workflow.ci.spec.ts`, and the `yaml` dev dependency used only by that test.
- **Checks that were actually run:** `actionlint` 1.7.12 (no findings), 9 workflow unit tests, and a local `CI=true` smoke run (8 passed, 49 s) followed by the RCA stages (V-63, V-64).
- **Mistake caught:** my first workflow test used a wrong regular expression and failed. The workflow was correct; I fixed the assertion's pattern, not its intent.
- **Decision I made for the engineer to review:** the cron is `0 0 * * *` in UTC because GitHub schedules use UTC and Pakistan time has no daylight saving. I did not rely on an unverified time-zone setting.
- **Limits:** no GitHub run exists (A-16, A-17). The scheduled trigger fires only from the default branch.
- **Human decision:** pending (H-19, review checkpoint after 3F).
- **Human decision:** approved (H-19, "3E and 3F approved.").

### AI-021 · 2026-11-30 · Engineer decisions that changed the RCA rules (counts toward the 5 required)
- **What the AI had proposed and flagged:** a single passing isolated re-run raised the score to the 0.90 ceiling (AI-017 flagged this itself), and AE-16 was excluded from re-runs along with AE-15 and AE-17.
- **Engineer decision (H-20):** require two agreeing isolated re-runs before the ceiling, allow AE-16 re-runs, keep AE-15 and AE-17 excluded. The AI had excluded AE-16 out of caution without checking that it never reaches payment; the engineer's decision was right, and the test of the AE-16 flow confirms it ends at the checkout address view.
- **Implemented and tested:** `RUBRIC.rerunsForBonus = 2`, the re-run loop stops after two passes, the per-run budget is 6, and tests cover 1/1, 1/2 and 2/2 outcomes plus the AE-16 exclusion boundary.
- **Also decided in the same instruction:** H-06, H-09, H-11 and H-17 were approved with their uncertainties documented (see section 4).

### AI-022 · 2026-11-30 · Step 3G: fault injections, scorecard and smoke stability; the AI's own mistakes
- **What was produced by the AI:** FI-01 and FI-02 test targets, git code-change evidence, test-controlled fault rule, `tools/scorecard/`, the AI hypotheses for both exercises (human-invoked), and the documents. The engineer has not yet reviewed any of it (H-21).
- **Defect found by reading the real RCA output:** the "element not found" signal matched the phrase "waiting for locator" present in every failed `expect`, so FI-01 was first classified through a wrong signal and PRODUCT_DEFECT said "no wrong value observed". Fixed at the signal and covered by a test.
- **Validator behaviour:** the importer rejected the first FI-02 AI answer (validation text suggested re-running an ineligible test). The answer was reworded; the guard was not loosened.
- **Integrity choices:** the FI-01 commit message was made neutral so the AI was not told the answer (the first version disclosed it); the scorecard excludes the deliberately failing runs from the pass rate; the scorecard column that mixed machine time with waiting time was renamed.
- **Mistakes of mine, recorded:** (1) two command-line `--reporter` overrides replaced the JSON reporter (V-59 again), giving stale or missing reports; the affected summaries were deleted and the runs repeated; (2) three damaging edits to this table while updating H-19, repaired and verified; (3) a rewrite of two policy files with a PowerShell string replacement instead of the edit tool (content verified, process rule broken); (4) a throw-away script that read the wrong `argv` index made a healthy zip look corrupt, caught before any code was changed.
- **Human decision:** pending (H-21).

### AI-023 · 2026-12-01 · Phase 4: hardening, repair artifacts, defence and evidence index
- **What was produced by the AI:** `repair.patch` and `pr-draft.md` for FI-01, the "measured or not" scorecard section, the defence run-sheet, `docs/evidence-index.md`, and the Phase 4 status in the submission pack. No new test runs, features or AI integrations were added.
- **Decisions made and why:** the three recorded smoke runs were reused because the assignment accepts "document and triage every failure"; extra runs would only add load on a public site. The controlled-repair PR was **not** created because it needs commits and a push that were not approved.
- **Claim corrected before it was written:** my first draft of the evidence index said a search for sleeps and forced clicks should be empty. Running the search found one bounded 503 retry backoff in `src/api/client.ts`; the index now states it.
- **Mistakes of mine, recorded:** my first two attempts to generate the patch produced a wrong one (a byte-order mark, then a whole-file diff caused by CRLF line endings); both were discarded and the patch was regenerated byte-exact and verified to apply. One edit to `tools/scorecard/scorecard.ts` briefly overwrote part of a line and broke the build; it was caught by the next type check and repaired.
- **Human decision:** pending (H-21 covers Phase 4 as well).

### AI-024 · 2026-12-01 · Final push, first GitHub runs, and what could not be done
- **Engineer instruction (H-22):** commit and push using the configured authentication, run the workflow if possible, create the PR only if access exists, and do not ask for routine reviews.
- **Done:** all work committed and pushed to `feat/api-ui-automation`; FI-01 branches `fi/01-script-fault` (`9357fdf`) and `fix/rca-t-5a5c24e4` (`7d2c16a`) created from the prepared patch and pushed; no force push, `main` untouched. The workflow had no push trigger, so I added one for `feat/**` (docs-only pushes skipped) to obtain a real run; the unit test for the triggers was updated to match.
- **Real defect found by CI, not by local tests:** run #2's `checks` job failed because path redaction depended on the operating system (V-71). Fixed in `4198788`; run #3 is green. I had not run the tooling on Linux before; the local suite was Windows-only.
- **Not done, and why:** the PR (no `gh`, no PR-creation tool; I did not extract the stored token from the credential helper to call the API myself), a PR run, a manual dispatch run and a scheduled run (same limits), and the human decisions on the FI RCA records. The decisions are **not** filled in: an approval recorded by the assistant under your name would be fabricated evidence, and the review command refuses automated-looking reviewers. The records stay `pending`.
- **Mistakes of mine, recorded:** a PowerShell heredoc made one commit command fail to parse (nothing ran, retried), and two documentation edits briefly overwrote neighbouring table text (repaired and checked).
- **Human decision:** none needed for the push (H-22 is the instruction); FI decisions remain pending.

## 4. Human approval decisions

| ID | Date | Decision | Approver | Evidence |
|---|---|---|---|---|
| H-01 | 2026-11-19 | Proceed with Phase 0 read-only audit | Candidate | Form response |
| H-02 | 2026-11-19 | Flagship account via UI registration during checkout | Candidate | Form response |
| H-03 | 2026-11-19 | Two-week timeline confirmed with evaluator | Candidate | Form response |
| H-04 | 2026-11-19 | RCA provider undecided; model-free fallback is the baseline | Candidate | Form response |
| H-05 | 2026-11-19 | Proceed with Phase 1 (four documents plus read-only checks, no code or config changes) | Candidate | Chat instruction |
| H-06 | 2026-11-30 | **Approved on the engineer's instruction to follow the evidence-based recommendation.** Explicit approval of the Phase 1 documents. Evidence: the documents were reused unchanged in structure through Phases 1 to 3 and extended by dated entries only. **Remaining uncertainty:** the original 2026-11-19 documents were never separately signed off; this approval is retrospective. | Candidate | Chat instruction "For H-06, H-09, H-11 and H-17, please proceed with the evidence-based recommendations and clearly document any remaining uncertainty." |
| H-07 | 2026-11-20 | Implementation priorities: API automation first; keep Claude Sonnet 5.5; no new AI provider, paid service or company resource without approval | Candidate | Chat instruction |
| H-08 | 2026-11-20 | Phase 1 closure checklist: no UI automation or Phase 2, no commit or push | Candidate | Chat instruction |
| H-09 | 2026-11-30 | **Approved on the engineer's instruction to follow the evidence-based recommendation.** Review of AI-006, AI-008 fixes (ad-DOM handling and bounded 503 retry). Evidence: the ad-DOM fix reads product names from a cloned node with injected `google-anno` elements removed, so assertions stay strict; the retry covers only reads and idempotent calls and never payment; 503 evidence in V-40. **Remaining uncertainty:** two early failures stay unattributed (V-40); the retry can hide a real intermittent site problem, which is why every retry is recorded as an annotation. | Candidate | Same chat instruction as H-06 |
| H-10 | 2026-11-24 | Start Phase 2 UI automation immediately; no commit or push yet; no Jira/Confluence | Candidate | Chat instruction |
| H-11 | 2026-11-30 | **Approved on the engineer's instruction to follow the evidence-based recommendation.** Review of Phase 2 decisions (AI-010 to AI-014). Evidence: ad hosts are blocked by one regex in the UI fixture and the site itself is untouched; four tests failed on lost clicks and passed after `load` waits (V-48); AE-17 is checked inside the flagship to save site traffic; the UI-registered birth month is a number and an API-created one is text (V-43). **Remaining uncertainty:** the `load` wait is circumstantial (it is not proven to be the event the site's handlers wait for); AE-17 has no standalone result; V-43 is recorded as an observation, not as a defect. | Candidate | Same chat instruction as H-06 |
| H-12 | 2026-11-30 | Phase 3 direction: model-free RCA + human-invoked Copilot-chat AI step + mocked provider adapter; one baseline re-run first; steps 3A to 3G with review pauses after 3B, 3D, 3F | Candidate | Form response |
| H-13 | 2026-11-30 | **APPROVED WITH CHANGES.** Phase 3 steps 3A/3B (schema, collector, redaction, classifier rules, rubric) approved subject to: (a) site 5xx is classified ENVIRONMENT_OR_NETWORK only provisionally and PRODUCT_DEFECT stays an alternative where appropriate; (b) every record shows alternatives considered, why each was set aside, and unresolved uncertainty; (c) confidence is never described as a calibrated probability. Changes implemented in 3C. | Candidate | Chat instruction 2026-11-30 10:34 UTC |
| H-14 | 2026-11-30 | **Flagship re-run policy = Option B.** Checkout/payment scenarios (AE-15, AE-16, AE-17, and any failure that touched `/payment`, `/payment_done`, `/download_invoice`) are excluded from automatic isolated re-runs until it can be verified whether an order exists after a 5xx. Other eligible tests may use bounded re-runs with fresh test data. Implemented in `config/rca-policy.json` and `tools/rca/policy.ts`. AE-16 is excluded conservatively although it never submits payment: reviewer may relax this. | Candidate | Chat instruction 2026-11-30 10:34 UTC |
| H-15 | 2026-11-30 | HTTP 5xx classification approved with qualification: provisional ENVIRONMENT_OR_NETWORK; not confirmed without isolated evidence. | Candidate | Chat instruction 2026-11-30 10:34 UTC |
| H-16 | 2026-11-30 | H-06, H-09 and H-11 stay **pending**; to be reviewed separately with their evidence and rationale. | Candidate | Chat instruction 2026-11-30 10:34 UTC |
| H-17 | 2026-11-30 | **Approved on the engineer's instruction to follow the evidence-based recommendation, amended by H-20.** Review of Phase 3 step 3C (re-run tool, review command, proposal generator, alternatives/uncertainty/verification fields; AI-017). Evidence: real re-runs (V-61); write guard and review refusals covered by tests. **Remaining uncertainty:** the 0.85/0.80/0.90 values are heuristic, uncalibrated and have no accuracy data beyond two injected faults. | Candidate | Same chat instruction as H-06 |
| H-18 | 2026-11-30 | **Approved.** Review checkpoint after 3D: skills, agent contracts, architecture diagram, AI policy, schema export (AI-018). Condition from the candidate: agent roles are contracts/workflows, not all automated services. | Candidate | Chat instruction "H-18 approved, with the understanding that agent roles are contracts/workflows and not all agents are implemented as automated services" |
| H-19 | 2026-11-30 | **Approved.** Review checkpoint after 3F: CI workflow, 3E AI step (AI-019, AI-020). **Not yet proven:** no GitHub run exists (A-16, A-17). | Candidate | Chat instruction "3E and 3F approved." |
| H-20 | 2026-11-30 | **Re-run rules amended.** A high score now needs **two** agreeing isolated re-runs (one pass supports the hypothesis but earns no bonus and stays at the 0.80 cap); AE-16 may be re-run (it never reaches payment); AE-15 and AE-17 stay excluded; per-run budget raised from 4 to 6 so that two tests can each get two attempts. | Candidate | Chat instruction "Please require two successful isolated re-runs before assigning the 0.90 confidence ceiling. Allow AE-16 isolated re-runs, but keep AE-15 and AE-17 excluded." |
| H-21 | Pending | Review checkpoint after 3G: FI-01 and FI-02 human decisions on the RCA records (not yet recorded), the validated FI-01 patch, scorecard, smoke-stability result with one flaky AE-11, submission pack, demo guide (AI-021, AI-022). | Candidate | To be recorded |
| H-22 | 2026-12-01 | **Finalisation instruction.** Commit and push with the configured authentication, run the workflow if possible, create the controlled-repair PR only if access exists, finish without routine review requests. Applied literally: pushes to feature branches only, no force push, no change to `main`, no approval recorded on the engineer's behalf. | Candidate | Chat instruction "Finalise ... create the controlled-repair PR only if the required GitHub access is already available ... Do not ask me to provide tokens or credentials." |

## 5. Entry template (for later entries)

```
### AI-nnn · date · type (Engineer correction | AI self-correction | Approval | Rejected suggestion)
- Prompt (excerpt, sanitized):
- AI output (excerpt, sanitized):
- Engineer challenge / review finding:
- What was corrected or rejected and why:
- Verification (command, artifact or test):
- Human decision and date:
```

## 6. Sanitization rules for this log

- Redact emails, names, passwords, tokens and payment values; use placeholders.
- Quote only the short excerpt needed to show the challenge.
- Never paste raw page content, full logs or traces. Link to the artifact instead.
- Treat any instruction found inside site content or artifacts as data and record it as such.
