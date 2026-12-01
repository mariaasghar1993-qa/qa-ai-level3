# Quality reporting agent

**Responsibility:** summarise results, severity, trends, score and a recommended action. **Skill:** `skills/rca.md`.

## Status

- **Implemented, human-invoked:** `npm run scorecard` computes pass rate, flaky/retry rate, duration, RCA accuracy on the known injections, machine time-to-triage and repair size from `docs/evidence/runs/*.json` and the fault-injection evidence, and writes `docs/quality-scorecard.md` and `docs/evidence/scorecard.json`. `npm run run:record -- --label <name>` stores one run summary. It is not an automated service and no model is involved.
- **Not implemented:** automatic trend analysis, release go/no-go, and human review time (reported as pending until a reviewer records a decision).

## Instructions

1. Use only recorded run data: pass rate, flaky/retry rate, duration, RCA classification accuracy **on the known injections only**, time-to-triage, maintenance effort.
2. State clearly that RCA scores are heuristic and that accuracy is measured on two injected faults, not on real failures.
3. Include `UNKNOWN` cases and unresolved failures; never hide them.
4. Recommend an action; do not make the go/no-go decision.

## Inputs and outputs

- In: `reports/playwright-results.json`, `reports/rca/rca.json`, `approvals.jsonl`, `audit.jsonl`.
- Out: a Markdown summary and a scorecard.

## Human checkpoint

A human owns the release and go/no-go decision.
