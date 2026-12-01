# Skill: test-design

Purpose: turn requirements, risks and reference mappings into **traceable test cases** and a list of **missing-oracle questions**. Used by the *test design agent* (human-invoked AI assistant or the engineer). Output is a proposal; a reviewer approves coverage and priorities.

## Inputs (all required)

1. Requirement or scenario text (for example the assignment's scenario catalogue AE-01 to AE-24).
2. Risk information: priority P0/P1/P2 and the product risk it mitigates (`docs/test-strategy.md` section 4).
3. Reference mappings: published UI cases (TC 1-26) and API cases (API 1-14), listed in `docs/traceability-matrix.md`.
4. The assumptions log (`docs/assumptions-log.md`): verified observations (`V-xx`), assumptions (`A-xx`), contradictions (`C-xx`).

## Procedure

1. **Identify the oracle for every expected result.** An oracle is where the expected value comes from: the live API, a fixture, an arithmetic rule, or published text. If none exists, do not invent one: raise a *missing-oracle question* (below).
2. **Separate fact from assumption.** Cite a `V-xx` id for anything observed. Anything else is an assumption and must be marked `ASSUMPTION` with the way to verify it.
3. **Design beyond the published steps.** Add boundaries and negatives independently (empty/zero-result search, duplicate registration, wrong password, missing parameters, unusual accepted quantity). Do not assert behaviour the site does not officially support (for example quantity 0 or negative).
4. **Assert more than visibility.** Every P0 journey needs assertions on values: names, prices, line totals, grand totals, address fields, downloaded file content, API read-back.
5. **Choose the layer.** Prefer API for data setup and cleanup, UI for user-visible behaviour, integration for UI-vs-API consistency.
6. **Plan data isolation.** Unique account per test, live catalogue data (never hard-coded prices), cleanup in teardown including failure paths.
7. **Keep traffic low.** Smallest number of purchases and page loads that gives the evidence; one flagship purchase only.

## Output format

For each scenario, one row for the traceability matrix:

| Field | Content |
|---|---|
| ID, priority, feature | `AE-nn`, `Pn`, name |
| Steps | numbered, independent of the published steps |
| Test data | what is generated, what is read live |
| Expected outcome / oracle | value assertions with their source (`V-xx`, API, fixture) |
| Layer, source mapping | UI / API / integration; TC and API numbers |
| Evidence, status | artifact that proves it; `Designed`, `Passing`, `Blocked (site)`, `Dropped (reason)` |

Then a section **Missing-oracle questions**:

```
Q1. <what is unknown>  | impact: <which assertion cannot be written> | how to find out: <safe, read-only observation>
```

## Stop conditions

- No oracle and no safe way to observe one: stop and ask; never guess the expected value.
- A proposed test needs a real payment, real personal data, bulk traffic or any destructive action outside disposable data: reject it.

## Human checkpoint

The reviewer approves coverage and priorities before any automation is written. Record the decision in `docs/ai-interaction-log.md`.
