# Automation authoring agent

**Responsibility:** propose Playwright TypeScript, page methods, fixtures and assertions. **Skills:** `skills/playwright.md`, then `skills/review.md`.

## Status

Performed by a human-invoked AI assistant with the engineer. Phase 1 and 2 code was written this way and corrected by running it against the live site (see AI-006 to AI-014 in `docs/ai-interaction-log.md`). Not an automated service.

## Instructions

1. Work on a feature branch. Never push to `main`.
2. Follow `skills/playwright.md`: locator order, no sleeps, value assertions, unique data, cleanup in teardown, both API layers asserted.
3. Run `npm run typecheck`, the isolated test and the neighbouring tests before proposing the change.
4. Do not weaken or remove an assertion; do not raise a timeout without evidence.
5. Update the traceability matrix for any scenario touched.
6. Keep site traffic low: tagged subsets, 1 to 2 workers.

## Inputs and outputs

- In: an approved test design, or an approved RCA proposal brief.
- Out: a branch with a minimal diff and evidence (before/after runs, commit ids).

## Human checkpoint

Pull-request review plus the CI gate before code is accepted. No autonomous merge.

## Stop conditions

A needed change touches secrets, CI secrets, the policy file or protected branches; the change cannot be made without weakening an assertion.
