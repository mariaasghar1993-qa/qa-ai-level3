# RCA summary

- Generated: 2026-11-30T12:13:38.291Z
- Commit: f65870461d71807d0096bb20ae2b7ffbe515dadb · Branch: feat/api-ui-automation
- Run: local run (no CI URL)
- Test result: **46 passed, 0 failed, 1 flaky, 0 skipped** (this report does not change that result)
- Bundle status: OK
- Analyzer: deterministic rules. **Every conclusion below is a hypothesis awaiting human review.**
- **How to read the confidence value:** it is a heuristic score produced by fixed rules (start value per rule, caps, deductions; see `skills/rca.md`). It is **not a calibrated probability**, and no calibration data exists. A classification is only treated as supported once an isolated re-run supports it; until then it is provisional.

## Overview

| Scenario | Test | Classification | Heuristic score | Verification | Severity | Status |
|---|---|---|---|---|---|---|
| AE-16 | [AE-16][P0] checkout shows the registered address as deliver | **ENVIRONMENT_OR_NETWORK** | 0.8 | NOT_VERIFIED | HIGH | HYPOTHESIS_PENDING_REVIEW |

## AE-16: [AE-16][P0] checkout shows the registered address as delivery and billing address, and the API agrees

- **Classification:** ENVIRONMENT_OR_NETWORK (heuristic score 0.8, not a probability; status HYPOTHESIS_PENDING_REVIEW)
- **Verification:** NOT_VERIFIED. Re-run policy: not eligible: The test already passed on a Playwright retry; that retry is the re-execution evidence.
- **First failure:** Step: Test.expect (Expect "toContainText"). Error: expect(locator).toContainText(expected) failed Later cleanup status: DELETED, DELETED, DELETED (downstream, not the first failure).
- **Likely root cause:** Provisional, not confirmed: The site or its CDN returned a server error (HTTP 5xx) for the request the test depended on; this is an environment condition, not a defect in the feature under test.
- **Recommended action:** Do not change the test yet: it passed on a Playwright retry, so that retry is the re-execution evidence. Record the failure as intermittent, keep it on the flaky-rate watch list, and escalate only if it recurs with a different cause. Whether to guard against 5xx on this step is a human decision.
- **Validation:** Compare the retry result with the first attempt in the trace, and track how often this test needs a retry across runs (scorecard flaky rate).
- **Reproduce:** `npx playwright test tests/ui/checkout.spec.ts -g "AE-16" --project=ui --workers=1`
- **Owner:** QA lead (environment)

Evidence:
- [supports] (error) Error: expect(locator).toContainText(expected) failed (src/pages/AuthPages.ts:36)
- [supports] (network) Site answered POST /login -> HTTP 503 before the failing assertion.
- [supports] (trace) Trace available for inspection — `reports/full-1/test-results/checkout-Checkout-AE-16-P0-0ae1b--address-and-the-API-agrees-ui/trace.zip`
- [supports] (screenshot) Screenshot at failure — `reports/full-1/test-results/checkout-Checkout-AE-16-P0-0ae1b--address-and-the-API-agrees-ui/test-failed-1.png`
- [supports] (console) Console error: Failed to load resource: the server responded with a status of 503 ()

Alternatives considered:
- **TIMING_OR_FLAKINESS**: PLAUSIBLE_UNRESOLVED (rule score 0.7). A server error explains the failure better than timing.
  - for: The test failed and then passed on retry (2 attempts).
- **LOCATOR_OR_UI_CHANGE**: PLAUSIBLE_UNRESOLVED (rule score 0.45). A server error was recorded; a missing element may be a consequence of an error page.
  - for: The expected element was not found and the test did not time out on navigation.
- **PRODUCT_DEFECT**: PLAUSIBLE_UNRESOLVED (kept by recorded decision) (rule score 0). Kept by decision H-14: a 5xx from the site could itself be a site-side defect (capacity or an unhandled error). Test evidence cannot decide that; it needs isolated re-runs and site-owner or health evidence.
- **TEST_SCRIPT_DEFECT**: NOT_SUPPORTED (rule score 0). A server error was recorded in the same test.
- **TEST_DATA_OR_STATE**: NOT_SUPPORTED (rule score 0). No cleanup failure and no "already exists" message.
- **THIRD_PARTY_DEPENDENCY**: NOT_SUPPORTED (rule score 0). No non-blocked third-party request failed and no injected third-party text appears in the failing value.

Unresolved uncertainty:
- No isolated re-run: The test already passed on a Playwright retry; that retry is the re-execution evidence.
- The response body of the error was not captured; only the status code supports the diagnosis.
- It is not known whether the test traffic itself (parallel workers) contributed to the site being overloaded.
- No independent site-health data exists for the time of the failure.
- Whether the 5xx is a site-side defect rather than a transient condition cannot be decided from this evidence.

Confidence notes:
- Capped at 0.8: this is a single observation without an isolated re-run.

Human decision: **pending**

