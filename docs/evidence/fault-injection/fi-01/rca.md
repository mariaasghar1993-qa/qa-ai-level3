# RCA summary

- Generated: 2026-11-30T11:47:16.618Z
- Commit: a8a620e450c148d3622edd08845aabe725cf0d04 · Branch: fi/01-script-fault
- Run: local run (no CI URL)
- Test result: **0 passed, 1 failed, 0 flaky, 0 skipped** (this report does not change that result)
- Bundle status: OK
- Analyzer: deterministic rules. **Every conclusion below is a hypothesis awaiting human review.**
- **How to read the confidence value:** it is a heuristic score produced by fixed rules (start value per rule, caps, deductions; see `skills/rca.md`). It is **not a calibrated probability**, and no calibration data exists. A classification is only treated as supported once an isolated re-run supports it; until then it is provisional.

## Overview

| Scenario | Test | Classification | Heuristic score | Verification | Severity | Status |
|---|---|---|---|---|---|---|
| FI-01 | [FI-01][P1] the cart line total equals the unit price times  | **TEST_SCRIPT_DEFECT** | 0.85 | RERUN_SUPPORTS | MEDIUM | HYPOTHESIS_PENDING_REVIEW |

## FI-01: [FI-01][P1] the cart line total equals the unit price times the chosen quantity

- **Classification:** TEST_SCRIPT_DEFECT (heuristic score 0.85, not a probability; status HYPOTHESIS_PENDING_REVIEW)
- **Verification:** RERUN_SUPPORTS. Re-run policy: eligible: Eligible for a bounded isolated re-run with fresh test data.
- **First failure:** Step: Test.expect (Expect "toHaveText"). Error: expect(locator).toHaveText(expected) failed
- **Likely root cause:** Supported by an isolated re-run, pending human review: The failing line was changed after the baseline (commit a8a620e) and its new expectation does not match what the page shows, while the recorded site responses were normal. The change, not the site, is the more likely cause.
- **Recommended action:** Review the failing line and its recent diff; propose the smallest fix. Do not remove or weaken the assertion.
- **Validation:** Check the commit diff for the changed line and re-run the isolated test after the proposed fix.
- **Reproduce:** `npx playwright test tests/fault-injection/fi01-cart-total.spec.ts -g "FI-01" --project=fi --workers=1`
- **Owner:** Test author

Evidence:
- [supports] (error) Error: expect(locator).toHaveText(expected) failed (tests/fault-injection/fi01-cart-total.spec.ts:18)
- [supports] (code-change) Code change: Line 18 of tests/fault-injection/fi01-cart-total.spec.ts was last changed by commit a8a620e, which is not part of the baseline main. Commit message: "test: update expected cart line total". The line read `await expect(app.cart.row(product.id).locator('.cart_total_price')).toHaveText(`Rs. ${unitPrice * quantity}`);` at the baseline and reads `await expect(app.cart.row(product.id).locator('.cart_total_price')).toHaveText(`Rs. ${unitPrice * (quantity + 1)}`);` now.
- [supports] (trace) Trace available for inspection — `reports/fi/fi-01-faulty/test-results/fi01-cart-total-Fault-inje-352fa-e-times-the-chosen-quantity-fi/trace.zip`
- [supports] (screenshot) Screenshot at failure — `reports/fi/fi-01-faulty/test-results/fi01-cart-total-Fault-inje-352fa-e-times-the-chosen-quantity-fi/test-failed-1.png`

Alternatives considered:
- **ENVIRONMENT_OR_NETWORK**: LESS_LIKELY (rule score 0.3). 1 earlier server error(s) were recovered from (the same request later succeeded), so they do not explain this failure. Isolated re-run failed 2/2: the failure reproduces, which a transient outage does not explain.
  - for: 1 site-503-retry annotation(s): the test already saw the site answer 503 earlier.
- **PRODUCT_DEFECT**: LESS_LIKELY (rule score 0.25). The failing line changed after the baseline (commit a8a620e); a mistake introduced by that change is the simpler explanation. The site is not versioned here, so a site change in the same period cannot be excluded.
  - for: The assertion compared a business value and failed while every recorded site response was non-5xx.
- **LOCATOR_OR_UI_CHANGE**: NOT_SUPPORTED (rule score 0). No strict-mode or not-found locator error signature.
- **TEST_DATA_OR_STATE**: NOT_SUPPORTED (rule score 0). No cleanup failure and no "already exists" message.
- **TIMING_OR_FLAKINESS**: NOT_SUPPORTED (rule score 0). No pass on retry and no unexplained timeout was recorded.
- **THIRD_PARTY_DEPENDENCY**: NOT_SUPPORTED (rule score 0). No non-blocked third-party request failed and no injected third-party text appears in the failing value.

Unresolved uncertainty:
- The tool shows that the failing line changed after the baseline; it does not prove which version of the expectation is correct. A reviewer must check the new expectation against the oracle (for example unit price times quantity).

Confidence notes:
- 2 agreeing isolated re-runs support this hypothesis: score raised by 0.1.

AI-assisted hypothesis (UNREVIEWED, advisory; ai-human-invoked, model: Claude Sonnet 5.5 (GitHub Copilot chat, VS Code), invoked by: mariaasghar1993-qa (engineer; assistant invoked in chat)). It does not change the classification above.
- AI classification: **TEST_SCRIPT_DEFECT** (the assistant's own heuristic judgement 0.8, not a probability). Agrees with the rules.
- Reasoning: The failing assertion line was changed after the baseline (E5), and the change replaces the multiplier `quantity` with `quantity + 1` in the expected value, so the test now expects a different arithmetic result than the one it was written to check. The isolated re-run failed 0/2 (E6), which a transient condition does not explain. The only server error (E3) was absorbed by the client retry (E4) and happened on a different request than the failing assertion.
- Evidence cited: E1, E3, E4, E5, E6
- Alternative PRODUCT_DEFECT: The failure begins at a line that was just edited (E5) and the failure reproduces identically (E6); a site defect that appeared at the same moment as the edit is a less simple explanation, but the evidence does not contain the value the page actually showed, so it is not excluded.
- Alternative ENVIRONMENT_OR_NETWORK: A 503 occurred earlier (E3) but was retried by the client (E4), and a failure that reproduces 0/2 (E6) is not what a transient outage looks like.
- Alternative LOCATOR_OR_UI_CHANGE: The error is a value comparison on an element that was found (E1, E2), not a missing or ambiguous element.
- Uncertainty: The evidence does not include the value the page displayed, so it cannot be shown from this bundle alone which side of the comparison (old or new expectation) matches the page.
- Uncertainty: The oracle (unit price times chosen quantity) is not in the evidence; the reviewer must check the new expression against it.
- Uncertainty: No information on who made the change or why; the commit message only says the expected total was updated.
- Suggested validation: Compare the line total shown on the cart page with the unit price multiplied by the chosen quantity, then compare that with the old and the new expression in the diff (E5). If the old expression matches, restore it on a branch and run the isolated test once.

Human decision: **pending**

