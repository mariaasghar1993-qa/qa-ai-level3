import path from 'node:path';
import { summarizeReport, writeRunSummary } from './summary';

function arg(name: string, fallback = ''): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? (process.argv[i + 1] as string) : fallback;
}

// Usage: npm run run:record -- --label smoke-1 [--note "..."] [--report reports/playwright-results.json]
const label = arg('label');
if (!label) {
  console.error('run:record needs --label <name>');
  process.exitCode = 1;
} else {
  try {
    const summary = summarizeReport(arg('report', path.join('reports', 'playwright-results.json')), label, arg('note'), arg('repo', '.'));
    const file = writeRunSummary(summary);
    const { expected, unexpected, flaky, skipped } = summary.stats;
    console.log(`run:record → ${file}: ${expected} passed, ${unexpected} failed, ${flaky} flaky, ${skipped} skipped in ${(summary.durationMs / 1000).toFixed(1)}s (commit ${summary.commit ?? 'unknown'}${summary.workingTreeClean === false ? ', working tree NOT clean' : ''})`);
  } catch (error) {
    console.error(`run:record failed: ${(error as Error).message}`);
    process.exitCode = 1;
  }
}
