import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { appendAudit } from './audit';
import { readApprovals } from './analyze';
import { rcaReportSchema, type Approval, type RcaRecord } from './schema';
import { readFileSync } from 'node:fs';

/** Directories a proposal may never be written into: the repository's code, configuration, CI and agent definitions. */
const PROTECTED_ROOTS = ['src', 'tests', 'tools', 'config', 'skills', 'agents', 'docs', '.github', 'node_modules'];

/**
 * Write guard. A proposal may only be written inside `<outDir>/proposals`, and never inside a protected repository folder.
 * It resolves the real path first, so `..` segments and absolute paths cannot escape.
 */
export function assertProposalPath(outDir: string, target: string): string {
  const allowed = path.resolve(outDir, 'proposals');
  const resolved = path.resolve(target);
  const rel = path.relative(allowed, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel) || rel === '') throw new Error(`Refused: ${target} is outside ${allowed}. Repair proposals are text briefs and never modify repository files.`);
  const fromRepo = path.relative(process.cwd(), resolved).split(path.sep)[0] ?? '';
  if (PROTECTED_ROOTS.includes(fromRepo)) throw new Error(`Refused: ${target} is inside the protected folder "${fromRepo}".`);
  return resolved;
}

const GUARDRAILS = [
  'Do not remove, loosen or skip an assertion to make the test pass.',
  'Do not raise a timeout unless evidence shows the condition legitimately needs longer; no fixed sleeps; no blanket force clicks.',
  'Keep tests independent: unique test data per test, cleanup in teardown.',
  'Make the smallest change that addresses the evidenced cause.',
  'Run `npm run typecheck` and the isolated test before opening a pull request; a reviewer signs off; nothing is merged automatically.',
];

interface Approach {
  changesCode: boolean;
  title: string;
  body: string[];
}

function approachFor(r: RcaRecord): Approach {
  switch (r.classification) {
    case 'ENVIRONMENT_OR_NETWORK':
      return {
        changesCode: false,
        title: 'No code change proposed',
        body: [
          'The evidence points to the site returning a server error. Changing the test would hide that, so no patch is proposed.',
          '**Decision for the reviewer (not a code change yet):** whether non-repeatable steps (payment, signup) should detect a 5xx response and report the run as an environment problem instead of an assertion failure. The existing retry helper deliberately does not cover non-idempotent submits.',
          '**Evidence still needed before any change:** an isolated re-run (not possible automatically for checkout scenarios under decision H-14), the error response body, and whether the site was unhealthy at that time.',
        ],
      };
    case 'TIMING_OR_FLAKINESS':
      return { changesCode: true, title: 'Synchronise on a condition', body: ['Locate the step in the trace where the action ran before the page was ready.', 'Replace the unsynchronised step with a wait on an element state or a response (for example `expect(locator).toBeVisible()` or `page.waitForResponse`), not a time.', 'Show before/after repeat runs; do not claim a fix from a single pass.'] };
    case 'LOCATOR_OR_UI_CHANGE':
      return { changesCode: true, title: 'Make the locator specific', body: ['Compare the locator in the page object with the page snapshot and the live page.', 'Prefer role, label or text locators, then stable attributes; if an exception is needed, explain it in a comment.', 'Update only the page object, not each test.'] };
    case 'TEST_SCRIPT_DEFECT':
      return { changesCode: true, title: 'Correct the test or helper', body: ['Review the failing line and the recent commit that touched it (`git log -p -- <file>`).', 'Fix the expectation or call; keep the assertion as strict as before.'] };
    case 'TEST_DATA_OR_STATE':
      return { changesCode: true, title: 'Fix data isolation or cleanup', body: ['Check `reports/cleanup-log.jsonl` and the fixture that creates the data.', 'Ensure unique data per test and cleanup in teardown, including failure paths.'] };
    case 'THIRD_PARTY_DEPENDENCY':
      return { changesCode: true, title: 'Isolate the third-party dependency', body: ['Confirm the failing request is outside the product.', 'Block or ignore it only with a documented reason, and keep assertions on product behaviour unchanged.'] };
    case 'PRODUCT_DEFECT':
      return { changesCode: false, title: 'No test change; draft a defect report', body: ['Do not change the test. Reproduce in isolation at least twice and confirm the expected value against its oracle (API or fixture).', 'Attach the trace, the expected value with its source, and the actual value.'] };
    default:
      return { changesCode: false, title: 'Investigate first', body: ['The evidence does not support a classification. Open the trace and screenshot, re-run in isolation where policy allows, and record findings in the assumptions log.'] };
  }
}

export function renderProposal(r: RcaRecord, decision: Approval | undefined): string {
  const a = approachFor(r);
  const draft = decision?.decision === 'APPROVED' ? 'Classification approved by a human.' : 'DRAFT: the classification has not been approved by a human yet.';
  const lines = [
    `# Repair proposal: ${r.scenario_id ?? r.test_id}`,
    '',
    '> **PROPOSAL ONLY. NOT APPLIED. No repository file was changed by this tool.** A human applies any change on a separate branch and a reviewer signs off. No automatic merge.',
    '',
    `- RCA record: \`${r.rcaId}\``,
    `- Classification: ${r.classification} (heuristic score ${r.confidence}, not a probability; verification: ${r.verification})`,
    `- Approval state: ${draft}`,
    `- Likely root cause: ${r.likely_root_cause}`,
    `- Proposal type: ${a.changesCode ? 'code change (to be drafted and reviewed)' : 'no code change'}`,
    '',
    `## ${a.title}`,
    '',
    ...a.body.map((b) => `- ${b}`),
    '',
    '## Scope',
    '',
    `- Starting point: \`${r.reproduction.replace(/^npx playwright test /, '').split(' -g')[0]}\``,
    `- Error location: see the RCA record evidence${r.evidence.find((e) => e.type === 'error')?.summary ? `: ${r.evidence.find((e) => e.type === 'error')?.summary}` : ''}`,
    `- Suggested branch: \`fix/rca-${r.test_id}\``,
    '- The deterministic tool does **not** generate a diff. A diff may be drafted by an AI assistant (human-invoked) from this brief and must pass the checks below.',
    '',
    '## Guardrails',
    '',
    ...GUARDRAILS.map((g) => `- ${g}`),
    '',
    '## Acceptance checks',
    '',
    `- [ ] Isolated run passes: \`${r.reproduction}\``,
    '- [ ] `npm run typecheck` passes',
    '- [ ] Before/after runs and commit ids recorded',
    '- [ ] A named reviewer has approved the change',
    '',
    '## Open uncertainty carried from the analysis',
    '',
    ...(r.unresolved_uncertainty.length > 0 ? r.unresolved_uncertainty.map((u) => `- ${u}`) : ['- None recorded.']),
    '',
  ];
  return lines.join('\n');
}

/** Writes one brief per classified record into `<outDir>/proposals`. Returns the files written. */
export function writeProposals(outDir: string): string[] {
  const report = rcaReportSchema.parse(JSON.parse(readFileSync(path.join(outDir, 'rca.json'), 'utf8')));
  const approvals = readApprovals(outDir);
  const dir = path.resolve(outDir, 'proposals');
  mkdirSync(dir, { recursive: true });
  const written: string[] = [];
  for (const r of report.records) {
    const target = assertProposalPath(outDir, path.join(dir, `${r.rcaId}.md`));
    const decision = [...approvals].reverse().find((d) => d.rcaId === r.rcaId);
    writeFileSync(target, renderProposal(r, decision));
    written.push(path.relative(process.cwd(), target));
  }
  appendAudit(outDir, { stage: 'proposal', actor: 'rca-proposals', action: `wrote ${written.length} proposal brief(s); no repository file was modified`, details: { files: written } });
  return written;
}
