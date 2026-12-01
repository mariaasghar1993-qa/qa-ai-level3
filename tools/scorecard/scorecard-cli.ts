import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { computeScorecard, loadRuns, renderMarkdown, type Injection } from './scorecard';

// Expected categories were fixed in docs/fault-injection.md before the RCA ran. They are data here, never derived from the RCA output.
const INJECTIONS: Injection[] = [
  { id: 'FI-01', expected: 'TEST_SCRIPT_DEFECT', dir: path.join('docs', 'evidence', 'fault-injection', 'fi-01'), repair: { filesChanged: 1, linesAdded: 1, linesRemoved: 1 } },
  { id: 'FI-02', expected: 'ENVIRONMENT_OR_NETWORK', dir: path.join('docs', 'evidence', 'fault-injection', 'fi-02'), repair: { filesChanged: 0, linesAdded: 0, linesRemoved: 0 } },
];

// Ordinary runs plus the controlled runs; the file list is explicit so a stray summary cannot change the headline numbers.
const INCLUDED = ['smoke-1', 'smoke-2', 'smoke-3', 'fi-control-before', 'fi-01-faulty', 'fi-01-fixed', 'fi-02-faulty', 'full-1'];

const runs = loadRuns().filter((r) => INCLUDED.includes(r.label));
const missing = INCLUDED.filter((l) => !runs.some((r) => r.label === l));
const card = computeScorecard(runs, INJECTIONS);
const labels = runs.map((r) => r.label);
mkdirSync(path.join('docs', 'evidence'), { recursive: true });
writeFileSync(path.join('docs', 'evidence', 'scorecard.json'), `${JSON.stringify(card, null, 2)}\n`);
writeFileSync(path.join('docs', 'quality-scorecard.md'), renderMarkdown(card, labels));
console.log(`scorecard → docs/quality-scorecard.md (${runs.length} runs; first-attempt pass ${card.totals.firstAttemptPassRate}%, flaky ${card.totals.flakyRate}%, RCA accuracy ${card.rcaAccuracyOnKnownInjections.correct}/${card.rcaAccuracyOnKnownInjections.total})`);
if (missing.length > 0) console.log(`  not yet recorded: ${missing.join(', ')}`);
