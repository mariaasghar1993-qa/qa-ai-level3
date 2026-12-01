# Repair proposal: FI-01

> **PROPOSAL ONLY. NOT APPLIED. No repository file was changed by this tool.** A human applies any change on a separate branch and a reviewer signs off. No automatic merge.

- RCA record: `rca-t-5a5c24e4-a8a620e`
- Classification: TEST_SCRIPT_DEFECT (heuristic score 0.85, not a probability; verification: RERUN_SUPPORTS)
- Approval state: DRAFT: the classification has not been approved by a human yet.
- Likely root cause: Supported by an isolated re-run, pending human review: The failing line was changed after the baseline (commit a8a620e) and its new expectation does not match what the page shows, while the recorded site responses were normal. The change, not the site, is the more likely cause.
- Proposal type: code change (to be drafted and reviewed)

## Correct the test or helper

- Review the failing line and the recent commit that touched it (`git log -p -- <file>`).
- Fix the expectation or call; keep the assertion as strict as before.

## Scope

- Starting point: `tests/fault-injection/fi01-cart-total.spec.ts`
- Error location: see the RCA record evidence: Error: expect(locator).toHaveText(expected) failed (tests/fault-injection/fi01-cart-total.spec.ts:18)
- Suggested branch: `fix/rca-t-5a5c24e4`
- The deterministic tool does **not** generate a diff. A diff may be drafted by an AI assistant (human-invoked) from this brief and must pass the checks below.

## Guardrails

- Do not remove, loosen or skip an assertion to make the test pass.
- Do not raise a timeout unless evidence shows the condition legitimately needs longer; no fixed sleeps; no blanket force clicks.
- Keep tests independent: unique test data per test, cleanup in teardown.
- Make the smallest change that addresses the evidenced cause.
- Run `npm run typecheck` and the isolated test before opening a pull request; a reviewer signs off; nothing is merged automatically.

## Acceptance checks

- [ ] Isolated run passes: `npx playwright test tests/fault-injection/fi01-cart-total.spec.ts -g "FI-01" --project=fi --workers=1`
- [ ] `npm run typecheck` passes
- [ ] Before/after runs and commit ids recorded
- [ ] A named reviewer has approved the change

## Open uncertainty carried from the analysis

- The tool shows that the failing line changed after the baseline; it does not prove which version of the expectation is correct. A reviewer must check the new expectation against the oracle (for example unit price times quantity).
