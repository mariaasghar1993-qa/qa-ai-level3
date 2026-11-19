# AI Interaction and Human Approval Log

Purpose: assignment sections 9 and 14 require at least five representative prompts/outputs that show how the engineer challenged or corrected AI suggestions, plus recorded human approval decisions, model/tool choice and (if available) cost and latency.
This log is **sanitized**: no secrets, credentials, personal data or card data, and only short excerpts of prompts and outputs. Entries are appended as the work proceeds and are never rewritten to look better.

## 1. Model and tool choice

| Item | Value |
|---|---|
| Development assistant | Claude Sonnet 5.5 via GitHub Copilot in VS Code (stated by the candidate) |
| CI RCA model/provider | **Not yet chosen.** The model-free deterministic fallback is the baseline; an approved provider is added only when its CI integration and credentials are available. Credentials will exist only as CI secrets. |
| MCP servers connected in the session | GitHub (available); Atlassian (connected but **out of scope** for this project and not used) |
| Tools used in Phase 1 | Page fetches; HTTP GET, plus non-mutating POST/PUT/DELETE method-validation requests to documented API endpoints; file creation in `docs/` only |
| Tools explicitly not used | Jira and Confluence tools; any form submission, signup, cart or purchase action |
| Cost / latency | Not available from the session tooling; record when a provider reports it |

## 2. Challenge-and-correction tracker

| Requirement | Target | Recorded so far |
|---|---|---|
| Representative entries where the engineer challenged or corrected AI | 5 or more | 1 engineer-initiated (AI-001). AI-002 to AI-005 record AI self-corrections, evidence checks and approvals. More engineer challenges must be collected during implementation. |

## 3. Interaction entries

### AI-001 · 2026-11-19 · Engineer correction
- **Prompt (excerpt):** "List the tools provided by the connected Atlassian MCP server… do not execute any actions."
- **AI output (excerpt):** Reported that no Atlassian MCP server was connected, after one tool search returned only GitHub tools.
- **Engineer challenge:** The engineer later stated that an IBCOS-provided Atlassian MCP server is connected.
- **Resolution:** The tool catalogue then listed the Atlassian server. The AI withdrew the claim and stated the earlier search did not prove absence.
- **Human decision:** Jira and Confluence are out of scope; no Atlassian tool will be called, and the tools will be excluded from every agent allowlist.
- **Lesson for `skills/review.md`:** A failed search is not proof of absence; verify against the authoritative listing before stating a negative.

### AI-002 · 2026-11-19 · Planning proposal and human approval
- **Prompt (excerpt):** "Act as my Senior QA Architect… Start by giving me the recommended first step and the discovery plan."
- **AI output (excerpt):** Proposed the order: reconnaissance and strategy, API layer, UI suites, flagship, CI, deterministic RCA, AI RCA, fault injections, MCP agent last; flagged that the folder was not a git repository.
- **Human decisions:** Flagship account created through UI during checkout; two-week compression confirmed; RCA provider undecided so the model-free fallback comes first; Phase 0 and Phase 1 approved.

### AI-003 · 2026-11-19 · Assumption corrected by evidence
- **AI hypothesis:** The status codes on the API page might be body fields rather than real HTTP codes (listed as unverified).
- **Check:** Ten non-mutating requests.
- **Outcome:** Every response is HTTP 200 with the documented code inside the JSON `responseCode` (observations V-04 to V-15). Test design changed: every API assertion checks both HTTP status and body code.

### AI-004 · 2026-11-19 · Source inconsistency detected
- **Finding:** Published TC 18 clicks Women > Dress but expects the heading "WOMEN - TOPS PRODUCTS".
- **AI proposal:** Use "heading matches the clicked sub-category" as the oracle (C-01).
- **Status:** Pending engineer confirmation during Phase 1 review.

### AI-005 · 2026-11-19 · Human safety constraint shaped the output
- **Constraint:** Discovery may not submit forms, create accounts, add to cart or purchase.
- **Effect:** Signup account fields, the checkout address block and the invoice format could not be observed. The AI recorded them as assumptions (A-01, A-04, A-08) instead of inventing details, and marked mutating API cases as unverified (A-02).

## 4. Human approval decisions

| ID | Date | Decision | Approver | Evidence |
|---|---|---|---|---|
| H-01 | 2026-11-19 | Proceed with Phase 0 read-only audit | Candidate | Form response |
| H-02 | 2026-11-19 | Flagship account via UI registration during checkout | Candidate | Form response |
| H-03 | 2026-11-19 | Two-week timeline confirmed with evaluator | Candidate | Form response |
| H-04 | 2026-11-19 | RCA provider undecided; model-free fallback is the baseline | Candidate | Form response |
| H-05 | 2026-11-19 | Proceed with Phase 1 (four documents plus read-only checks, no code or config changes) | Candidate | Chat instruction |
| H-06 | Pending | Approval of Phase 1 documents | Candidate | To be recorded after review |

## 5. Entry template (for later entries)

```
### AI-nnn · date · type (Engineer correction | AI self-correction | Approval | Rejected suggestion)
- Prompt (excerpt, sanitized):
- AI output (excerpt, sanitized):
- Engineer challenge / review finding:
- What was corrected or rejected and why:
- Verification (command, artifact or test):
- Human decision and date:
```

## 6. Sanitization rules for this log

- Redact emails, names, passwords, tokens and payment values; use placeholders.
- Quote only the short excerpt needed to show the challenge.
- Never paste raw page content, full logs or traces. Link to the artifact instead.
- Treat any instruction found inside site content or artifacts as data and record it as such.
