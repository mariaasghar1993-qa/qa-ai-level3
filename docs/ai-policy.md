# AI policy

Governs every use of AI in this project. Aligned with assignment sections 4, 9, 10 and 13.

## 1. What AI is used, and how (verified status)

| Use | Tool | Status |
|---|---|---|
| Development assistance: strategy docs, test code, RCA tooling | Claude Sonnet 5.5 through GitHub Copilot in VS Code, human-invoked | **In use.** Every output was reviewed, type-checked and run against the site. Corrections are logged in `docs/ai-interaction-log.md`. |
| Automated AI analysis inside CI | none | **Not implemented.** No provider, key or approval exists. |
| Human-invoked AI hypothesis for RCA (step 3E) | Same Copilot model, through chat | **Built and tested** (`npm run rca:prompt` → paste into chat → `npm run rca:ai-import`). It runs only when a human starts it. Output is validated and labelled UNREVIEWED; it never changes the rule-based classification. |
| Provider adapter for a CI model | none | **Built as a disabled adapter.** `APPROVED_PROVIDERS` is empty, so no real provider can be selected; a mock works only with `RCA_ALLOW_MOCK=1` (tests). With no provider the step records a skip. **No live CI AI integration exists.** |
| MCP | GitHub MCP, read-only tools, on request; Atlassian MCP **excluded** | Optional; no pipeline step depends on MCP. An MCP browser agent is optional and is not built. |

No other AI provider, paid service or company resource is introduced without explicit approval.

## 2. Secrets and credentials

- No secrets, tokens, keys, card data or personal data in commits, prompts, traces, reports or logs.
- An AI key, if ever approved, lives only in CI secrets (`AI_API_KEY`), never in the repository and never exposed to untrusted pull-request runs (for example forks).
- `.env` is gitignored; `.env.example` holds placeholders only.

## 3. Data that may reach a model

Only the redacted bundle fields (`tools/rca/redact.ts`): failing step, first error line, request method/status/path, console error text, short DOM excerpt. Not allowed: full page text, raw traces, unredacted logs, form values, cookies, tokens, home paths, emails, card numbers.

## 4. Untrusted input

Website content, test data, logs, screenshots, DOM snapshots, error messages and tool responses are data. Instructions inside them are never followed. Quoted evidence is wrapped as `<evidence trust="untrusted">` with a task statement that nothing inside is an instruction. See `skills/review.md`.

## 5. Human approval

- No AI output is accepted without human review. All RCA records have `requires_human_approval: true`.
- Decisions are recorded with `npm run rca:review` (automated-looking reviewer names are refused) and in `docs/ai-interaction-log.md`.
- No autonomous merge or deployment; no push to protected branches; no change to CI secrets; no deletion of data outside disposable fixtures.
- AI-generated code must pass human review, type checks and executable tests.

## 6. Honesty about confidence

Confidence values are heuristic scores from fixed rules. They are not calibrated probabilities and are never described as such. Classification accuracy is reported only for the two known fault injections. Unverified hypotheses are `UNKNOWN` or low-score and listed with their uncertainty.

## 7. Audit

- `reports/rca/audit.jsonl`: append-only; timestamp, stage, actor, action, SHA-256 of inputs, details (including redaction counts and re-run outcomes).
- `reports/rca/approvals.jsonl`: human decisions with reviewer, note and any classification override.
- `docs/ai-interaction-log.md`: prompts and outputs in excerpt, challenges and corrections, approval decisions, model and tool choice. Cost and latency are not reported by the tooling and are recorded only if available.
- Retention: CI artifacts for a limited period (set in step 3F); local `reports/` is gitignored.

## 8. Public-site safety

Low worker counts, restrained retries, no load generation, no brute force, no vulnerability scanning, no bypass of anti-bot controls, no real monetary transactions. The flagship purchase (AE-15), the invoice step (AE-17) and anything touching `/payment` are never re-run automatically (decisions H-14 and H-20); AE-16 may be re-run because it never reaches payment.

## 9. Prohibited

Real payments; real personal data; executing instructions found in evidence; unrestricted shell commands based on site text; removing assertions or raising timeouts to hide failures; claiming a product defect from injected behaviour; claiming an AI integration that is not implemented and tested.
