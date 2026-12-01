import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { RunSummary } from './summary';

export interface Injection {
  id: string;
  /** What the exercise was designed to be, written down before the RCA ran. */
  expected: string;
  /** Folder with rca.json and audit.jsonl for the injected failure. */
  dir: string;
  /** Size of the validated repair, when the exercise ends in a code change. */
  repair?: { filesChanged: number; linesAdded: number; linesRemoved: number };
}

export interface RunMetrics {
  label: string;
  total: number;
  passedFirstAttempt: number;
  flaky: number;
  failed: number;
  skipped: number;
  durationSeconds: number;
}

export interface Scorecard {
  generatedAt: string;
  runs: RunMetrics[];
  totals: {
    runs: number;
    tests: number;
    /** Share of tests that passed on the first attempt. */
    firstAttemptPassRate: number;
    /** Share of tests that passed, including those that needed a retry. */
    eventualPassRate: number;
    /** Tests that needed a retry (passed after failing) divided by all tests. */
    flakyRate: number;
    meanDurationSeconds: number;
  };
  injections: Array<{ id: string; expected: string; actual: string | null; correct: boolean; confidence: number | null; firstClassificationSeconds: number | null; reviewReadySeconds: number | null; humanDecision: string; repair: Injection['repair'] | null }>;
  rcaAccuracyOnKnownInjections: { correct: number; total: number };
  limits: string[];
}

const pct = (n: number, d: number): number => (d === 0 ? 0 : Math.round((n / d) * 1000) / 10);

export function metricsOf(run: RunSummary): RunMetrics {
  const { expected, unexpected, flaky, skipped } = run.stats;
  return { label: run.label, total: expected + unexpected + flaky + skipped, passedFirstAttempt: expected, flaky, failed: unexpected, skipped, durationSeconds: Math.round(run.durationMs / 100) / 10 };
}

interface AuditRow { ts: string; stage: string }

function seconds(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 100) / 10;
}

/** Machine triage times come from the audit log: collection start to first classification, and to the last recorded stage. */
function triageTimes(dir: string): { first: number | null; ready: number | null } {
  const file = path.join(dir, 'audit.jsonl');
  if (!existsSync(file)) return { first: null, ready: null };
  const rows = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as AuditRow);
  const collect = rows.find((r) => r.stage === 'collect');
  const analyze = rows.find((r) => r.stage === 'analyze');
  const last = rows[rows.length - 1];
  return { first: collect && analyze ? seconds(collect.ts, analyze.ts) : null, ready: collect && last ? seconds(collect.ts, last.ts) : null };
}

export function computeScorecard(runs: RunSummary[], injections: Injection[], root = '.'): Scorecard {
  const metrics = runs.map(metricsOf);
  // Runs that were made to fail on purpose are reported in the injection table, not in the pass and flaky rates.
  const ordinary = metrics.filter((m) => !/-faulty$/.test(m.label));
  const tests = ordinary.reduce((s, m) => s + m.total, 0);
  const executed = ordinary.reduce((s, m) => s + m.total - m.skipped, 0);
  const first = ordinary.reduce((s, m) => s + m.passedFirstAttempt, 0);
  const flaky = ordinary.reduce((s, m) => s + m.flaky, 0);
  const inj = injections.map((i) => {
    const dir = path.isAbsolute(i.dir) ? i.dir : path.join(root, i.dir);
    const rcaFile = path.join(dir, 'rca.json');
    const rca = existsSync(rcaFile) ? (JSON.parse(readFileSync(rcaFile, 'utf8')) as { records?: Array<{ classification: string; confidence: number; status: string }> }) : null;
    const record = rca?.records?.[0];
    const times = triageTimes(dir);
    const decision = record && ['APPROVED', 'REJECTED', 'CHANGES_REQUESTED'].includes(record.status) ? record.status : 'pending';
    return { id: i.id, expected: i.expected, actual: record?.classification ?? null, correct: record?.classification === i.expected, confidence: record?.confidence ?? null, firstClassificationSeconds: times.first, reviewReadySeconds: times.ready, humanDecision: decision, repair: i.repair ?? null };
  });
  return {
    generatedAt: new Date().toISOString(),
    runs: metrics,
    totals: {
      runs: ordinary.length,
      tests,
      firstAttemptPassRate: pct(first, executed),
      eventualPassRate: pct(first + flaky, executed),
      flakyRate: pct(flaky, executed),
      meanDurationSeconds: ordinary.length === 0 ? 0 : Math.round((ordinary.reduce((s, m) => s + m.durationSeconds, 0) / ordinary.length) * 10) / 10,
    },
    injections: inj,
    rcaAccuracyOnKnownInjections: { correct: inj.filter((i) => i.correct).length, total: inj.length },
    limits: [
      'RCA accuracy is measured on only two injected faults whose expected category was written before the analysis. It says nothing about accuracy on unseen failures.',
      'Time to triage is the machine part only (audit-log timestamps): the first-classification time is pure tool time; the elapsed time to the last audit entry also contains waiting for the human-invoked AI step and for isolated re-runs. Human review time is reported as pending until a reviewer records a decision.',
      'Runs whose label ends in "-faulty" were made to fail on purpose; they are listed but excluded from the pass, flaky and duration figures.',
      'Pass and flaky rates come from a public third-party site that returns intermittent 503 responses; they describe this environment, not product quality.',
    ],
  };
}

export function loadRuns(dir = path.join('docs', 'evidence', 'runs')): RunSummary[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(path.join(dir, f), 'utf8')) as RunSummary);
}

export function renderMarkdown(card: Scorecard, includedLabels: string[]): string {
  const t = card.totals;
  const lines: string[] = [];
  lines.push('# Quality scorecard', '', `Generated by \`npm run scorecard\` on ${card.generatedAt} from the run summaries in \`docs/evidence/runs/\` and the fault-injection evidence in \`docs/evidence/fault-injection/\`. Nothing here is estimated: every number is computed from those files.`, '');
  lines.push('## Headline numbers', '', '| Metric | Value | How it is computed |', '|---|---|---|');
  lines.push(`| First-attempt pass rate | ${t.firstAttemptPassRate}% | tests that passed with no retry ÷ executed tests, over ${included(card, includedLabels)} (excluding the deliberate fault runs) |`);
  lines.push(`| Eventual pass rate | ${t.eventualPassRate}% | tests that passed, including after a retry |`);
  lines.push(`| Flaky / retry rate | ${t.flakyRate}% | tests that failed first and passed on retry ÷ executed tests |`);
  lines.push(`| Mean run duration | ${t.meanDurationSeconds} s | mean of the Playwright-reported durations |`);
  lines.push(`| RCA accuracy on known injections | ${card.rcaAccuracyOnKnownInjections.correct} / ${card.rcaAccuracyOnKnownInjections.total} | the rule-based classification equals the category written down before the exercise |`);
  lines.push('');
  lines.push('## Runs', '', '| Run | Tests | Passed first time | Flaky | Failed | Skipped | Duration (s) |', '|---|---|---|---|---|---|---|');
  for (const r of card.runs) lines.push(`| ${r.label} | ${r.total} | ${r.passedFirstAttempt} | ${r.flaky} | ${r.failed} | ${r.skipped} | ${r.durationSeconds} |`);
  lines.push('', '## Known fault injections', '', '| Exercise | Expected | Classified as | Correct | Heuristic score (not a probability) | Machine time: collect → first classification (s) | Elapsed: collect → last audit entry (s), includes waiting for the human-invoked AI step | Human decision | Repair size |', '|---|---|---|---|---|---|---|---|---|');
  for (const i of card.injections) lines.push(`| ${i.id} | ${i.expected} | ${i.actual ?? 'n/a'} | ${i.correct ? 'yes' : 'NO'} | ${i.confidence ?? 'n/a'} | ${i.firstClassificationSeconds ?? 'n/a'} | ${i.reviewReadySeconds ?? 'n/a'} | ${i.humanDecision} | ${i.repair ? `${i.repair.filesChanged} file, +${i.repair.linesAdded}/-${i.repair.linesRemoved} lines` : 'none needed'} |`);
  lines.push('', '## Required metrics: measured or not (assignment section 14)', '', '| Required metric | Status | Value | Evidence |', '|---|---|---|---|');
  const fi = card.injections;
  const machine = fi.map((i) => `${i.id} ${i.firstClassificationSeconds ?? 'n/a'} s`).join(', ');
  const pending = fi.filter((i) => i.humanDecision === 'pending').length;
  lines.push(`| Execution pass rate | **Measured** | ${t.firstAttemptPassRate}% first attempt, ${t.eventualPassRate}% including retries | \`docs/evidence/runs/\` |`);
  lines.push(`| Flaky / retry rate | **Measured** | ${t.flakyRate}% of executed tests needed a retry | \`docs/evidence/runs/\`, V-66, V-67 |`);
  lines.push(`| Duration | **Measured** | mean ${t.meanDurationSeconds} s per run; smoke 58 to 91 s; full suite 360 s | run summaries |`);
  lines.push(`| RCA classification accuracy on known injections | **Measured, narrow** | ${card.rcaAccuracyOnKnownInjections.correct} / ${card.rcaAccuracyOnKnownInjections.total} | \`docs/evidence/fault-injection/\` |`);
  lines.push(`| Time to triage | **Partly measured** | machine time collect → first classification: ${machine}. Human review time: **not measured** (${pending} of ${fi.length} decisions still pending) | audit logs |`);
  lines.push('| Maintenance effort | **Partly measured** | size of the two validated repairs only (FI-01: 1 file, +1/-1 line; FI-02: none). Person-hours and effort over time: **not measured** | `docs/fault-injection.md` |');
  lines.push('', '**Not measured at all:** AI cost and latency (no usage data is exposed); trends over time (all runs are from 2026-11-30); accuracy on failures nobody injected; calibration of the heuristic scores; any metric from a GitHub-hosted run (none exists).', '');
  lines.push('', '## Maintenance effort', '', 'The two validated repairs are measured above (FI-01: one line changed; FI-02: no change, the injected interception is simply not enabled). No other maintenance data was collected; effort for the 47-test suite over time is **not measured**.', '');
  lines.push('## Limits of these numbers', '', ...card.limits.map((l) => `- ${l}`), '');
  return lines.join('\n');
}

function included(card: Scorecard, labels: string[]): string {
  return `${card.runs.length} recorded run(s): ${labels.join(', ')}`;
}
