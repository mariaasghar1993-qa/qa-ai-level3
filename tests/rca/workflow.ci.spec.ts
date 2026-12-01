import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

interface Step { name?: string; if?: string; run?: string; uses?: string; id?: string; env?: Record<string, string>; 'continue-on-error'?: boolean; with?: Record<string, unknown> }
interface Job { steps: Step[]; 'timeout-minutes'?: number; env?: Record<string, string> }
interface Workflow { on: Record<string, unknown>; permissions: Record<string, string>; jobs: Record<string, Job> }

const WORKFLOW_FILE = '.github/workflows/playwright.yml';
const raw = readFileSync(WORKFLOW_FILE, 'utf8');
const wf = parse(raw) as Workflow;
const siteSteps = wf.jobs['site-tests']!.steps;
const stepRunning = (needle: string): Step => {
  const s = siteSteps.find((x) => x.run?.includes(needle));
  if (!s) throw new Error(`no step runs "${needle}"`);
  return s;
};

test.describe('CI workflow keeps the assignment requirements', () => {
  test('[CI] runs on pull request, manual dispatch and a daily schedule at 05:00 Asia/Karachi (00:00 UTC)', async () => {
    expect(Object.keys(wf.on).sort()).toEqual(['pull_request', 'push', 'schedule', 'workflow_dispatch']);
    expect((wf.on.push as { branches: string[] }).branches).toEqual(['feat/**']);
    expect((wf.on.schedule as Array<{ cron: string }>)[0]!.cron).toBe('0 0 * * *');
    expect(raw).toContain('05:00 Asia/Karachi');
    expect(raw).not.toContain('pull_request_target');
  });

  test('[CI] token is read-only, jobs have timeouts, no checkout keeps credentials', async () => {
    expect(wf.permissions).toEqual({ contents: 'read' });
    for (const job of Object.values(wf.jobs)) expect(job['timeout-minutes'], 'timeout').toBeGreaterThan(0);
    const checkouts = Object.values(wf.jobs).flatMap((j) => j.steps).filter((s) => s.uses?.startsWith('actions/checkout'));
    expect(checkouts.length).toBeGreaterThan(0);
    for (const c of checkouts) expect(c.with?.['persist-credentials']).toBe(false);
  });

  test('[CI] every RCA stage always runs and can never change the test result', async () => {
    for (const cmd of ['rca:collect', 'rca:analyze', 'rca:rerun', 'rca:ai']) {
      const s = stepRunning(cmd);
      expect(s.if, `${cmd} if`).toContain('always()');
      expect(s['continue-on-error'], `${cmd} continue-on-error`).toBe(true);
    }
  });

  test('[CI] the Playwright step decides the job result and is not hidden', async () => {
    const tests = stepRunning('npx playwright test');
    expect(tests.id).toBe('tests');
    expect(tests['continue-on-error']).toBeUndefined();
    expect(tests.if).toBeUndefined();
    expect(tests.run).toContain('--grep @smoke');
    expect(tests.run).not.toContain('rca');
  });

  test('[CI] secrets are used by one step only, never on pull requests, and never by the test steps', async () => {
    const withSecrets = siteSteps.filter((s) => JSON.stringify(s).includes('secrets.'));
    expect(withSecrets.map((s) => s.run)).toEqual(['npm run rca:ai']);
    expect(withSecrets[0]!.if).toContain("github.event_name != 'pull_request'");
    expect(JSON.stringify(wf.jobs['site-tests']!.env)).not.toContain('secrets.');
    expect(JSON.stringify(wf.jobs['checks'])).not.toContain('secrets.');
  });

  test('[CI] re-runs happen only on trusted events and only after a test failure', async () => {
    const s = stepRunning('rca:rerun');
    expect(s.if).toContain("github.event_name != 'pull_request'");
    expect(s.if).toContain("steps.tests.outcome == 'failure'");
  });

  test('[CI] pull requests and pushes run the smoke subset and only the schedule runs the full suite', async () => {
    const expr = wf.jobs['site-tests']!.env!.SUITE!;
    expect(expr).toContain("github.event_name == 'schedule' && 'full'");
    expect(expr).toMatch(/\|\| 'smoke'\) \}\}$/);
    expect(stepRunning('npx playwright test').run).toContain('--project=integration');
  });

  test('[CI] reports, traces and screenshots are uploaded even when tests fail', async () => {
    const up = siteSteps.find((s) => s.uses?.startsWith('actions/upload-artifact'))!;
    expect(up.if).toBe('always()');
    const paths = String(up.with?.path);
    expect(paths).toContain('reports/');
    expect(paths).toContain('test-results/');
    expect(up.with?.['retention-days']).toBeGreaterThan(0);
  });

  test('[CI] the RCA gets full history and the pull-request base commit as an env value, never inside shell code', async () => {
    const checkout = siteSteps.find((s) => s.uses?.startsWith('actions/checkout'))!;
    expect(checkout.with?.['fetch-depth']).toBe(0);
    const collect = stepRunning('rca:collect');
    expect(collect.env?.RCA_BASELINE).toContain('github.event.pull_request.base.sha');
    expect(collect.run).not.toContain('github.event');
  });

  test('[CI] website content and user input are never interpolated into shell code', async () => {
    for (const s of siteSteps) expect(s.run ?? '', s.name).not.toMatch(/\$\{\{\s*(github\.event\.|inputs\.)/);
  });
});
