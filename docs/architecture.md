# Architecture

Status legend: **[built]** implemented and tested; **[planned: ...]** not built at the time of writing. Nothing marked planned is claimed as working. Steps 3A to 3G are built; the remaining planned items are things that cannot exist without an approval or a push (a live CI model, a real GitHub run).

## 1. System diagram

```mermaid
flowchart TD
  subgraph Triggers
    PR[Pull request]
    SCH["Schedule 05:00 Asia/Karachi = 00:00 UTC"]
    MAN[Manual dispatch / local run]
  end

  subgraph Tests["Playwright suite [built]"]
    UI["tests/ui + page objects (src/pages)"]
    API["tests/api + typed client (src/api, Zod)"]
    INT[tests/integration: UI vs API]
    FIX["fixtures: unique account per test, API cleanup (src/fixtures)"]
  end

  SITE[("automationexercise.com (third-party practice site)")]

  subgraph Evidence["Evidence [built]"]
    REP["reports/: JSON, JUnit, HTML, cleanup-log"]
    TR["test-results/: trace, screenshot, video"]
  end

  subgraph RCA["tools/rca [built, model-free]"]
    COL["rca:collect: redact, trace parse, stale-trace guard"]
    BUN[(bundle.json)]
    ANA["rca:analyze: rules, alternatives, uncertainty"]
    RER["rca:rerun: eligible tests only, bounded"]
    REPORT[(rca.json + rca.md)]
    AUD[(audit.jsonl)]
    PRO["rca:propose: briefs, write guard"]
  end

  AI["AI hypothesis step: human-invoked Copilot chat [built 3E]"]
  REV["rca:review: named human decision"]
  APP[(approvals.jsonl)]
  PATCH["Branch + patch drafted by human or assistant [built as a manual flow: FI-01 replay]"]
  PRR["Pull request + CI gate + reviewer [planned: needs a push and a reviewer]"]:::planned
  QR["Quality scorecard: npm run scorecard [built 3G]"]
  FI["Fault injection: FI-01 script fault, FI-02 network fault [built 3G]"]
  CIAI["Automated model call in CI [planned: needs an approved provider]"]:::planned

  PR --> Tests
  SCH --> Tests
  MAN --> Tests
  Tests <--> SITE
  Tests --> REP
  Tests --> TR
  REP --> COL
  TR --> COL
  COL --> BUN --> ANA
  ANA --> REPORT
  ANA -. eligible failures .-> RER
  RER --> SITE
  RER --> ANA
  ANA --> AUD
  COL --> AUD
  BUN -. redacted snippets only .-> AI
  AI -. validated, labelled .-> REPORT
  REPORT --> REV --> APP
  REPORT --> PRO --> PATCH --> PRR
  REPORT --> QR
  FI -. known faults .-> Tests
  BUN -. blocked: no approved provider .-> CIAI

  classDef planned stroke-dasharray: 5 5,fill:#f6f6f6;
```

**Approval gate:** nothing in `REPORT` is accepted until a named human runs `rca:review`. Patches are never applied by the tooling; they go through a branch, a pull request, CI and a reviewer.

## 2. Components

| Layer | Folder | Role |
|---|---|---|
| Page objects | `src/pages/` | All locators and page behaviour; tests read as business steps |
| API client | `src/api/` | `APIRequestContext` calls, Zod validation, 503 handling for idempotent calls |
| Fixtures | `src/fixtures/` | Unique account per test, teardown cleanup with log, ad-host blocking for UI |
| Utilities | `src/utils/` | Test data, oracles, price parsing, cleanup log |
| Tests | `tests/ui`, `tests/api`, `tests/integration`, `tests/fault-injection` | 20 UI scenario ids, 19 API tests, 1 consistency test, 2 fault-injection targets (green in their normal state) |
| RCA tooling | `tools/rca/` | Collector (including git code-change evidence), redaction, classifier, re-run, review, proposals, audit, AI step, schema export |
| Scorecard | `tools/scorecard/` | Run summaries and the quality scorecard generator |
| RCA tests | `tests/rca/` | Unit tests of the tooling, no browser and no site traffic |
| Skills and agents | `skills/`, `agents/` | Instruction contracts |
| Policy | `config/rca-policy.json` | Re-run limits and exclusions |
| Docs | `docs/` | Strategy, traceability, assumptions, AI log, this file, AI policy, schemas |

## 3. Data flow, interfaces and stop conditions per stage

| Stage | Trigger | Inputs | Outputs | Interface | Stops or degrades when |
|---|---|---|---|---|---|
| Test run | PR, schedule, manual | Tests, config | JSON/JUnit/HTML, traces, cleanup log | Playwright CLI | Test result is final and is never altered by later stages |
| Collect | After the test step, always | `reports/playwright-results.json`, `test-results/`, cleanup log | `bundle.json`, audit entry | `npm run rca:collect` | Report missing or corrupt: writes `NO_REPORT` and continues; trace from another run: rejected |
| Analyze | After collect | `bundle.json`, optional `rerun.json`, approvals | `rca.json`, `rca.md`, audit entry | `npm run rca:analyze` | No bundle: writes an empty valid report and continues |
| Re-run | Manual or CI step, eligible failures only | `bundle.json`, policy | `rerun.json`, separate evidence folder, audit entries | `npm run rca:rerun` | Checkout/payment excluded; unhealthy site; budget reached; file outside allowlist |
| AI hypothesis | Human-invoked | Redacted snippets only | Labelled hypothesis file, validated against schema | Copilot chat [built 3E; no automated provider] | Schema invalid; secret or instruction in evidence |
| Review | Human | `rca.json` | `approvals.jsonl`, audit entry | `npm run rca:review` | Automated-looking reviewer, unknown id, empty note: refused |
| Proposal | After review | `rca.json`, approvals | `proposals/*.md` | `npm run rca:propose` | Path outside `proposals/` or inside a protected folder: refused |

## 4. Failure isolation

- The RCA stages are wrapped so they cannot fail the pipeline, and they run after the tests with `if: always()` [CI wiring built in 3F: defined, statically checked and run locally, not yet run on GitHub].
- Secrets are never required by tests or by the model-free RCA. A future AI step reads its key from a CI secret that is not exposed to untrusted pull-request runs.

## 5. Not covered here

Fault-injection evidence is in `docs/fault-injection.md` and `docs/evidence/`; the scorecard is `docs/quality-scorecard.md`; the index of all deliverables is `docs/submission-pack.md`.
