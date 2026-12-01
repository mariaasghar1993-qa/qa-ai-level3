import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { RUBRIC } from '../../tools/rca/classify';
import { buildSchemas, SCHEMA_FILE } from '../../tools/rca/export-schema';
import { DEFAULT_POLICY } from '../../tools/rca/policy';
import { RCA_CATEGORIES } from '../../tools/rca/schema';

const read = (p: string): string => readFileSync(p, 'utf8');

const SKILLS = ['skills/test-design.md', 'skills/playwright.md', 'skills/rca.md', 'skills/review.md'];
const ROLE_FILES = ['agents/test-design-agent.md', 'agents/authoring-agent.md', 'agents/execution-orchestrator.md', 'agents/rca-agent.md', 'agents/repair-proposal-agent.md', 'agents/quality-reporting-agent.md'];

test.describe('Skills, agents and docs stay consistent with the code', () => {
  test('[RCA] all required skill and agent files exist', async () => {
    for (const f of [...SKILLS, ...ROLE_FILES, 'agents/orchestrator.md', 'docs/architecture.md', 'docs/ai-policy.md', 'docs/rca-schema.json']) expect(existsSync(f), f).toBe(true);
  });

  test('[RCA] the orchestrator references every skill and every role file and lists the required contract sections', async () => {
    const text = read('agents/orchestrator.md');
    for (const f of [...SKILLS, ...ROLE_FILES]) expect(text, f).toContain(f);
    for (const heading of ['When each skill executes', 'Tools allowed', 'Handoffs', 'Budgets', 'Retry limits', 'Exit conditions']) expect(text, heading).toContain(heading);
  });

  test('[RCA] every role file states a human checkpoint', async () => {
    for (const f of ROLE_FILES) expect(read(f), f).toMatch(/Human checkpoint/i);
  });

  test('[RCA] skills/rca.md lists every category, the rubric values from the code and the not-a-probability statement', async () => {
    const text = read('skills/rca.md');
    for (const c of RCA_CATEGORIES) expect(text, c).toContain(c);
    const values: number[] = [RUBRIC.globalCap, RUBRIC.capWithoutRerun.ENVIRONMENT_OR_NETWORK ?? 0.8, RUBRIC.capWithoutRerun.PRODUCT_DEFECT ?? 0.5, RUBRIC.missingTracePenalty, RUBRIC.closeCompetitorPenalty, RUBRIC.rerunBonus, RUBRIC.unknownBelow, RUBRIC.reviewTier];
    for (const value of values) {
      expect(text, String(value)).toContain(value.toFixed(2));
    }
    expect(text).toContain(`**${RUBRIC.rerunsForBonus === 2 ? 'Two' : 'N'}** agreeing isolated re-runs`);
    expect(text).toContain('not a calibrated probability');
    for (const scenario of DEFAULT_POLICY.rerun.excludedScenarios) expect(text, scenario).toContain(scenario);
  });

  test('[RCA] docs/rca-schema.json is in sync with the Zod schemas', async () => {
    expect(JSON.parse(read(SCHEMA_FILE))).toEqual(JSON.parse(JSON.stringify(buildSchemas())));
  });

  test('[RCA] the AI policy does not claim a live CI AI integration, and no agent or skill file allows Atlassian tools', async () => {
    const policy = read('docs/ai-policy.md');
    expect(policy).toMatch(/Automated AI analysis inside CI[^\n]*Not implemented/);
    expect(policy).toContain('Atlassian MCP');
    for (const f of [...SKILLS, ...ROLE_FILES, 'agents/orchestrator.md']) expect(read(f), f).not.toMatch(/createJiraIssue|getJiraIssue|searchJiraIssues|createConfluencePage|getConfluencePage/);
    expect(read('agents/orchestrator.md')).toMatch(/Jira and Confluence/);
  });

  test('[RCA] the architecture document contains a diagram and marks unbuilt parts as planned', async () => {
    const text = read('docs/architecture.md');
    expect(text).toContain('```mermaid');
    expect(text).toMatch(/\[planned/);
    expect(text).toContain('Quality scorecard');
  });

  test('[RCA] the fault-injection, scorecard, submission and demo documents exist and keep their honesty statements', async () => {
    for (const f of ['docs/fault-injection.md', 'docs/quality-scorecard.md', 'docs/submission-pack.md', 'docs/demo-guide.md', 'docs/evidence-index.md', 'docs/evidence/scorecard.json', 'docs/evidence/fault-injection/fi-01/repair.patch', 'docs/evidence/fault-injection/fi-01/pr-draft.md']) expect(existsSync(f), f).toBe(true);
    expect(read('docs/evidence/fault-injection/fi-01/pr-draft.md')).toMatch(/PR #1 is OPEN, not merged/);
    expect(read('docs/quality-scorecard.md')).toContain('Not measured at all');
    const fi = read('docs/fault-injection.md');
    expect(fi).toContain('FI-01');
    expect(fi).toContain('FI-02');
    expect(fi).toMatch(/Human decision[^\n]*pending/i);
    expect(fi).toMatch(/sandbox/i);
    expect(read('docs/submission-pack.md')).toMatch(/Not yet done|Gaps/i);
  });
});
