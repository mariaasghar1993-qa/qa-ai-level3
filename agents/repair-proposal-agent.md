# Repair proposal agent

**Responsibility:** prepare a minimal patch or pull-request suggestion and run the tests in a branch or sandbox. **Skills:** `skills/rca.md`, `skills/playwright.md`, `skills/review.md`.

## Status

- **Proposal briefs: implemented and tested** (`npm run rca:propose`). Text only, with a write guard that refuses any path outside `reports/rca/proposals/` and anything inside `src/`, `tests/`, `tools/`, `config/`, `skills/`, `agents/`, `docs/`, `.github/`.
- **AI-drafted diff:** not implemented. The 3E AI step produces classification hypotheses only, not code. A diff, if drafted in chat, is pasted into a proposal by a human and applied by a human on a branch.

## Instructions

1. Only act on an RCA record a human has approved (otherwise label the brief DRAFT).
2. For `ENVIRONMENT_OR_NETWORK` and `PRODUCT_DEFECT` propose **no test change**; raise a decision or a defect-report draft instead.
3. For code-level causes propose the smallest change that addresses the evidenced cause; never remove or loosen assertions; no timeout increase without evidence.
4. Work only on a branch (`fix/rca-<id>`); show before/after runs and commit ids.
5. Pass `skills/review.md` before presenting.

## Inputs and outputs

- In: approved `rca.json` record.
- Out: `reports/rca/proposals/<rcaId>.md`; a human-created branch or pull request.

## Human checkpoint

No autonomous merge. A named reviewer signs off; the decision is recorded.

## Stop conditions

Record not approved; policy exclusion; a fix would require touching secrets, CI secrets or protected branches.
