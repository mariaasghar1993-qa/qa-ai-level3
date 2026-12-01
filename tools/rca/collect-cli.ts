import path from 'node:path';
import { collect } from './collect';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? (process.argv[i + 1] as string) : fallback;
}

// This stage must never make a CI run fail on its own: the original test result is what the pipeline reports.
try {
  const bundle = collect({
    reportPath: arg('report', path.join('reports', 'playwright-results.json')),
    resultsDir: arg('results-dir', 'test-results'),
    cleanupLogPath: arg('cleanup-log', path.join('reports', 'cleanup-log.jsonl')),
    outDir: arg('out', path.join('reports', 'rca')),
    siteHost: arg('site-host', 'automationexercise.com'),
    // Revision known to be green (for pull requests, the base commit). Without it no code-change claim is made.
    baseline: arg('baseline', process.env.RCA_BASELINE ?? '') || null,
    repoDir: arg('repo', '.'),
  });
  console.log(`rca:collect → ${bundle.status}: ${bundle.failures.length} failure(s), ${bundle.warnings.length} warning(s). Written to ${arg('out', path.join('reports', 'rca'))}/bundle.json`);
} catch (error) {
  console.error(`rca:collect failed to produce a bundle: ${(error as Error).message}`);
}
