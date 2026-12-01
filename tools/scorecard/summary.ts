import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

type Json = Record<string, any>;

export interface RunTest {
  /** Test title as reported by Playwright. It contains only the scenario id and a description, never test data. */
  title: string;
  project: string;
  status: string;
  attempts: number;
  durationMs: number;
}

export interface RunSummary {
  label: string;
  recordedAt: string;
  note: string;
  commit: string | null;
  branch: string | null;
  workingTreeClean: boolean | null;
  settings: { workers: number | null; retries: number | null; ci: boolean };
  stats: { expected: number; unexpected: number; flaky: number; skipped: number };
  /** Wall-clock duration of the Playwright run, from its own report. */
  durationMs: number;
  tests: RunTest[];
}

function git(args: string[], repoDir = '.'): string | null {
  try {
    return execFileSync('git', ['-C', repoDir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

function* walk(suite: Json): Generator<{ spec: Json; test: Json }> {
  for (const spec of suite.specs ?? []) for (const test of spec.tests ?? []) yield { spec, test };
  for (const child of suite.suites ?? []) yield* walk(child);
}

/** Turns a Playwright JSON report into a small, committable summary. No error text, URLs or test data are copied. */
export function summarizeReport(reportPath: string, label: string, note = '', repoDir = '.'): RunSummary {
  if (!existsSync(reportPath)) throw new Error(`Playwright JSON report not found: ${reportPath}`);
  const report = JSON.parse(readFileSync(reportPath, 'utf8')) as Json;
  const tests: RunTest[] = [];
  for (const suite of report.suites ?? []) {
    for (const { spec, test } of walk(suite)) {
      const results = (test.results ?? []) as Json[];
      tests.push({
        title: String(spec.title),
        project: String(test.projectName ?? ''),
        status: String(test.status),
        attempts: results.length,
        durationMs: results.reduce((sum, r) => sum + Number(r.duration ?? 0), 0),
      });
    }
  }
  const stats = (report.stats ?? {}) as Json;
  const workers = report.config?.workers;
  const retries = report.config?.projects?.[0]?.retries;
  const porcelain = git(['status', '--porcelain'], repoDir);
  return {
    label,
    recordedAt: new Date().toISOString(),
    note,
    commit: git(['rev-parse', '--short', 'HEAD'], repoDir),
    branch: git(['branch', '--show-current'], repoDir),
    workingTreeClean: porcelain === null ? null : porcelain === '',
    settings: { workers: typeof workers === 'number' ? workers : null, retries: typeof retries === 'number' ? retries : null, ci: Boolean(process.env.CI) },
    stats: { expected: Number(stats.expected ?? 0), unexpected: Number(stats.unexpected ?? 0), flaky: Number(stats.flaky ?? 0), skipped: Number(stats.skipped ?? 0) },
    durationMs: Math.round(Number(stats.duration ?? 0)),
    tests,
  };
}

export function writeRunSummary(summary: RunSummary, dir = path.join('docs', 'evidence', 'runs')): string {
  if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(summary.label)) throw new Error('Label must be lowercase letters, digits and dashes.');
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${summary.label}.json`);
  writeFileSync(file, `${JSON.stringify(summary, null, 2)}\n`);
  return file;
}
