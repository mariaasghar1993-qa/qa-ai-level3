import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { analyze } from '../../tools/rca/analyze';
import { bundleSchema, type Failure, type RcaReport } from '../../tools/rca/schema';

export const tmpDir = (prefix = 'rca-ai-'): string => mkdtempSync(path.join(os.tmpdir(), prefix));

/** Writes a bundle for the given failures, runs the rule-based analysis, and returns the report. */
export function prepare(dir: string, failures: Failure[]): RcaReport {
  mkdirSync(dir, { recursive: true });
  const bundle = bundleSchema.parse({
    schemaVersion: 1,
    generatedAt: '2026-01-01T00:00:00Z',
    run: { runUrl: null, commitSha: 'abcdef1234567', branch: 'x', startedAt: null, workers: 1, totals: { expected: 0, unexpected: failures.length, flaky: 0, skipped: 0 } },
    status: 'OK',
    warnings: [],
    redactions: {},
    failures,
  });
  writeFileSync(path.join(dir, 'bundle.json'), JSON.stringify(bundle));
  return analyze(dir);
}
