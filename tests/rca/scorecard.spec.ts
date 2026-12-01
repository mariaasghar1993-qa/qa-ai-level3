import { expect, test } from '@playwright/test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { computeScorecard, renderMarkdown } from '../../tools/scorecard/scorecard';
import type { RunSummary } from '../../tools/scorecard/summary';

const run = (label: string, expected: number, unexpected: number, flaky: number, durationMs: number): RunSummary => ({
  label, recordedAt: 'x', note: '', commit: null, branch: null, workingTreeClean: null,
  settings: { workers: 1, retries: 1, ci: true }, stats: { expected, unexpected, flaky, skipped: 0 }, durationMs, tests: [],
});

function injectionDir(classification: string, audit: Array<{ ts: string; stage: string }>): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'rca-score-'));
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'rca.json'), JSON.stringify({ records: [{ classification, confidence: 0.8, status: 'HYPOTHESIS_PENDING_REVIEW' }] }));
  writeFileSync(path.join(dir, 'audit.jsonl'), audit.map((a) => JSON.stringify(a)).join('\n'));
  return dir;
}

test.describe('Quality scorecard', () => {
  test('[SCORE] rates are computed from the recorded runs, and deliberate fault runs are left out of them', async () => {
    const card = computeScorecard([run('smoke-1', 8, 0, 0, 60_000), run('smoke-2', 7, 0, 1, 90_000), run('fi-01-faulty', 0, 1, 0, 20_000)], []);
    expect(card.totals.runs).toBe(2);
    expect(card.totals.tests).toBe(16);
    expect(card.totals.firstAttemptPassRate).toBe(93.8);
    expect(card.totals.eventualPassRate).toBe(100);
    expect(card.totals.flakyRate).toBe(6.3);
    expect(card.totals.meanDurationSeconds).toBe(75);
    expect(card.runs).toHaveLength(3);
  });

  test('[SCORE] accuracy compares the classification with the category fixed in advance, and an unreviewed record stays "pending"', async () => {
    const right = injectionDir('TEST_SCRIPT_DEFECT', [
      { ts: '2026-12-01T10:00:00.000Z', stage: 'collect' },
      { ts: '2026-12-01T10:00:02.500Z', stage: 'analyze' },
      { ts: '2026-12-01T10:01:00.000Z', stage: 'rerun' },
    ]);
    const wrong = injectionDir('UNKNOWN', []);
    const card = computeScorecard([], [{ id: 'A', expected: 'TEST_SCRIPT_DEFECT', dir: right }, { id: 'B', expected: 'ENVIRONMENT_OR_NETWORK', dir: wrong }]);
    expect(card.rcaAccuracyOnKnownInjections).toEqual({ correct: 1, total: 2 });
    expect(card.injections[0]).toMatchObject({ correct: true, firstClassificationSeconds: 2.5, reviewReadySeconds: 60, humanDecision: 'pending' });
    expect(card.injections[1]).toMatchObject({ correct: false, actual: 'UNKNOWN', firstClassificationSeconds: null });
  });

  test('[SCORE] the markdown states what was measured and what was not, and never reports a pending human decision as done', async () => {
    const dir = injectionDir('TEST_SCRIPT_DEFECT', [{ ts: '2026-12-01T10:00:00.000Z', stage: 'collect' }, { ts: '2026-12-01T10:00:02.000Z', stage: 'analyze' }]);
    const md = renderMarkdown(computeScorecard([run('smoke-1', 8, 0, 0, 60_000)], [{ id: 'A', expected: 'TEST_SCRIPT_DEFECT', dir }]), ['smoke-1']);
    expect(md).toContain('Required metrics: measured or not');
    expect(md).toContain('**Partly measured**');
    expect(md).toContain('Human review time: **not measured** (1 of 1 decisions still pending)');
    expect(md).toContain('**Not measured at all:**');
  });

  test('[SCORE] missing evidence gives n/a, never an invented value', async () => {
    const card = computeScorecard([], [{ id: 'C', expected: 'X', dir: path.join(tmpdir(), 'does-not-exist-rca') }]);
    expect(card.injections[0]).toMatchObject({ actual: null, correct: false, confidence: null, reviewReadySeconds: null });
  });
});
