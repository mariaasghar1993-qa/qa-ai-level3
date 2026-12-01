# Controlled fault-injection exercises (assignment section 12)

Two exercises were run: **FI-01** (script fault) and **FI-02** (network fault). FI-03 (flaky timing) is a stretch exercise and was **not done**.

**Rules followed:** no product defect was created on the live site; no fault is a real change to the site; nothing was claimed as a product defect; the expected category of each exercise was fixed (see the table) before the RCA ran; every analysis is a hypothesis awaiting a human decision.

| Exercise | Injected change | Expected category (fixed in advance) | Classified as | Correct |
|---|---|---|---|---|
| FI-01 | One expected cart total changed in the test (`unitPrice * quantity` to `unitPrice * (quantity + 1)`) | `TEST_SCRIPT_DEFECT` | `TEST_SCRIPT_DEFECT`, heuristic score 0.85 | yes |
| FI-02 | `page.route` answers one `add_to_cart` request with HTTP 503, inside one test only | `ENVIRONMENT_OR_NETWORK` (labelled test-controlled) | `ENVIRONMENT_OR_NETWORK`, score 0.80, test-controlled, `PRODUCT_DEFECT` ruled out | yes |

The score is a heuristic, **not a calibrated probability**. Accuracy is 2 of 2 on two faults whose answer the author knew; that is a demonstration, not a measurement of accuracy on unseen failures.

## Important limitation: where the commits live

You asked that nothing be committed yet, and FI-01 needs real commits on a dedicated branch. The FI-01 branch flow was therefore run in a **sandbox clone** (a copy of the working tree in a temporary folder, with its own throw-away git repository), not in this repository. The commit IDs below belong to that sandbox. The code, tests and RCA tooling are the ones in this repository; the sandbox history is kept in `docs/evidence/fault-injection/fi-01/git-history.txt`. After approval the flow can be replayed on a real branch (see "Replay in the real repository"). FI-02 needs no commit: it ran in this working tree (base commit `f658704` plus the uncommitted Phase 3 work).

## FI-01: script fault

**Target:** `tests/fault-injection/fi01-cart-total.spec.ts`: add product 1 with quantity 3, open the cart, expect the line total to equal unit price × quantity.

| Step | Commit / run | Result |
|---|---|---|
| Control (before any fault) | run summary `docs/evidence/runs/fi-control-before.json` | FI-01 and FI-02 pass |
| Baseline | sandbox `f0e5b70` on `main` | green |
| Fault | sandbox `a8a620e` on branch `fi/01-script-fault`, message "test: update expected cart line total" | `docs/evidence/runs/fi-01-faulty.json`: 0 passed, 1 failed (1 worker, 0 retries) |
| Repair | sandbox `fc0e69f` on branch `fix/rca-t-5a5c24e4` | `docs/evidence/runs/fi-01-fixed.json`: 1 passed; `git diff f0e5b70 fc0e69f` on the file is empty, i.e. the repair restored the baseline line exactly |

The commit message was written neutrally on purpose so that the AI step was not told the answer. (The first version said "deliberate script fault"; it was reworded and the collection redone. The deterministic rules never read commit messages.)

**What the RCA found** (`docs/evidence/fault-injection/fi-01/rca.md`):

- Classification `TEST_SCRIPT_DEFECT`, score 0.85, verification `RERUN_SUPPORTS`: two isolated re-runs failed 0/2 (the failure is reproducible, so a transient outage does not explain it).
- Located the changed commit: line 18 was last changed by `a8a620e`, which is not part of baseline `main`; shows the old and the new line.
- Alternatives: `PRODUCT_DEFECT` less likely (the line changed after the baseline; the site is not versioned here, so a coincident site change is not excluded); `ENVIRONMENT_OR_NETWORK` less likely (an earlier real 503 on `/api/productsList` was absorbed by the client retry and does not explain a reproducible failure).
- Unresolved: the tool shows that the line changed, **not** which version is correct. The oracle (unit price × quantity) must be checked by a human.

**Screenshot oracle:** `docs/evidence/fault-injection/fi-01/failure-screenshot.png` shows the page displaying Rs. 500 × 3 = **Rs. 1500**, which matches the old expression. The test expected Rs. 2000, so the page is right and the edited expectation is wrong. This is human-visible evidence; the tool did not use the screenshot.

**AI hypothesis** (human-invoked; assistant in Copilot chat; imported and validated: 1 accepted, 0 rejected; `ai/response.json`, `ai/hypotheses.json`): `TEST_SCRIPT_DEFECT`, own judgement 0.8, cites E1, E3 to E6, lists `PRODUCT_DEFECT`, `ENVIRONMENT_OR_NETWORK` and `LOCATOR_OR_UI_CHANGE` as alternatives and says the received value is missing from the evidence. It is labelled UNREVIEWED and did not change the rule-based classification.

**Rebuttal (drafted by the assistant for the engineer to confirm, edit or replace):** the AI answer reasons from a diff alone and could not see the displayed value; it would have reached the same conclusion for a legitimate change to the expected value. The screenshot and the unit-price oracle are what settle it, not the AI. The AI's 0.8 should not be read as accuracy; it is its own judgement. The sandbox flow also means the "located commit" is from a throw-away repository.

**Repair proposal:** `docs/evidence/fault-injection/fi-01/proposals/rca-t-5a5c24e4-a8a620e.md` (brief only; the tool applied nothing). The one-line repair (`+1/-1`) was applied by hand on the sandbox fix branch and validated by the passing run above.

**Human decision: pending.** To record it (the file is the committed evidence copy):

```powershell
npm run rca:review '--' --out docs\evidence\fault-injection\fi-01 --id rca-t-5a5c24e4-a8a620e --decision APPROVED --reviewer "<your name>" --note "<why, at least 10 characters>"
```

## FI-02: network fault

**Target:** `tests/fault-injection/fi02-network.spec.ts`: from the product list, add product 1 to the cart and expect the "added to cart" dialog. With `FI_FAULT=network` the test registers `page.route('**/add_to_cart/*', ...)` which answers with HTTP 503 and the header `x-fault-injection: FI-02`, and adds a `fault-injection` annotation. The fault is only inside that test's browser context; the interception answers locally, so no changed or malicious request is sent to the site.

| Step | Run | Result |
|---|---|---|
| Before (control) | `fi-control-before` (CI settings) | passes |
| Faulty | `fi-02-faulty`, `FI_FAULT=network`, 1 worker, 0 retries, base commit `f658704` plus uncommitted work | fails: dialog never appears |
| After (fix = remove the interception) | the same test with the flag unset is the control run above | passes |

There is no code change to repair: the "fix" is to not enable the interception, which the RCA recommended. A control run confirming that is the one recorded before the fault (`fi-control-before`); it was not repeated after.

**What the RCA found** (`docs/evidence/fault-injection/fi-02/rca.md`): `ENVIRONMENT_OR_NETWORK` 0.80; network evidence `GET /add_to_cart/1 -> HTTP 503` **with the marker header `x-fault-injection: FI-02` read from the trace** plus the test's own annotation, so it is labelled a test-controlled fault; `PRODUCT_DEFECT` is `RULED_OUT` (an injected fault must never be claimed as a product defect); not eligible for automatic re-run (it would fail again by design). Unresolved: how the product handles a failed add-to-cart is not tested; the synthetic response says nothing about real availability; the reviewer should confirm in the test code that the interception is local.

**AI hypothesis** (`ai/`): `ENVIRONMENT_OR_NETWORK`, own judgement 0.8, cites the annotation and the marker header. **The first answer was rejected by the importer** because its validation text suggested re-running a test that is not eligible; I reworded it (the guard was not loosened) and it was accepted. Both facts are in the audit log (`audit.jsonl`: "0 accepted, 1 rejected", then "1 accepted, 0 rejected"); the rejection reason text itself was only printed to the console and is not stored.

**Rebuttal (draft for the engineer):** the category name `ENVIRONMENT_OR_NETWORK` is slightly misleading, since nothing in the environment failed; the assignment allows "or test-controlled fault", and the record says so in words. The classification leans on text written by the test author (annotation and header), so a stricter reviewer should read the test code. A real 503 from the site would carry no marker and would be classified differently (and provisionally).

**Human decision: pending.**

```powershell
npm run rca:review '--' --out docs\evidence\fault-injection\fi-02 --id rca-t-d3b021c6-f658704 --decision APPROVED --reviewer "<your name>" --note "<why, at least 10 characters>"
```

## Things found while doing the exercises (not hidden)

- **A classifier bug:** the "element not found" signal matched the text "waiting for locator" which appears in the call log of every failed `expect`. FI-01 was first classified through that wrong signal. Found by reading the real RCA output, fixed at the signal, covered by a test (`tests/rca/fault-injection.spec.ts`). All 116 RCA unit tests pass after the fix.
- **A wrong baseline argument** (`main~1`) made the tool refuse to claim anything and fall back to `UNKNOWN`; this is the designed behaviour, then redone with `main`.
- A genuine **site 503** happened during the FI-01 faulty run and was absorbed by the API client retry; the RCA listed it as evidence and set it aside.
- I twice used `--reporter=...` on the command line, which replaces the configured JSON reporter (V-59), producing stale or missing reports; the affected summaries were deleted and the runs repeated.

## Replay in the real repository (done 2026-12-01, without a PR)

The branch flow was replayed on the real repository: `fi/01-script-fault` (fault commit `9357fdf`, neutral message) and `fix/rca-t-5a5c24e4` (repair commit `7d2c16a`, made by applying `repair.patch`), both based on feature-branch commit `e1de21b` and pushed to `origin`. The repaired file is byte-identical to the correct file (`git diff e1de21b 7d2c16a -- tests/fault-injection/fi01-cart-total.spec.ts` is empty) and `npm run typecheck` is clean on the fix branch. The failing and passing **test runs** are still the ones recorded in the sandbox rehearsal (same file content); they were not repeated on the real commits. The pull request itself is **not opened**: no GitHub write tool is available here. Use the compare link in `docs/evidence/fault-injection/fi-01/pr-draft.md`.

## Evidence index

- `docs/evidence/fault-injection/fi-01/`, `fi-02/`: `bundle.json`, `rca.json`, `rca.md`, `rerun.json` (FI-01), `audit.jsonl`, `ai/` (prompt, response, accepted hypothesis), `proposals/` (FI-01), `failure-screenshot.png`, `git-history.txt` (FI-01).
- `docs/evidence/runs/`: run summaries (`fi-control-before`, `fi-01-faulty`, `fi-01-fixed`, `fi-02-faulty`).
- Traces and videos stay local in the git-ignored `reports/fi/` (they hold unredacted browser data).
