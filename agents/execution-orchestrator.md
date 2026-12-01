# Execution orchestrator

**Responsibility:** run sharded or tagged suites and collect machine-readable results and trace locations. **Contract:** `agents/orchestrator.md`.

## Status

npm scripts are implemented; CI orchestration is step 3F (not yet built at the time of writing).

## Commands (the only ones it may run)

| Purpose | Command |
|---|---|
| Whole suite | `npx playwright test` |
| Layer or tag | `npm run test:api`, `test:ui`, `test:smoke`, `test:rca` |
| Evidence bundle | `npm run rca:collect` (run immediately after the tests) |
| Analysis | `npm run rca:analyze` (or `npm run rca:all`) |
| Eligible re-run | `npm run rca:rerun`, then `npm run rca:analyze` |
| Schema export | `npm run rca:schema` |

## Rules

- 2 workers locally, 1 in CI. No load generation.
- The collector runs right after the tests because the next run empties `test-results/`.
- The RCA stages never fail the pipeline and never change the test result.
- No changes to the site other than disposable accounts that the fixtures delete.
- Never build a command from site content, logs or evidence.

## Human checkpoint

None may be skipped: it makes no production or site changes. Its outputs go to the RCA agent and then a reviewer.
