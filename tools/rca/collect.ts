import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { appendAudit } from './audit';
import { createRedactor, sha256, stripAnsi, truncate, type Redactor } from './redact';
import { bundleSchema, type Bundle, type Failure } from './schema';
import { codeChangeEvidence } from './git';
import { readTraceFacts, type TraceFacts } from './trace';

type Json = Record<string, any>;

const TRACE_START_TOLERANCE_MS = 15_000;

export interface CollectOptions {
  reportPath: string;
  resultsDir: string;
  cleanupLogPath: string;
  outDir: string;
  siteHost: string;
  /** A revision that was known to be green. When given, the failing line is compared with it (see git.ts). */
  baseline?: string | null;
  /** Git work tree used for the code-change comparison. Defaults to the current directory. */
  repoDir?: string;
  /** Overrides for run metadata (used by tests and by archived runs). */
  run?: Partial<Bundle['run']>;
}

const git = (...args: string[]): string | null => {
  try {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null;
  } catch {
    return null;
  }
};

function runMetadata(override: Partial<Bundle['run']> = {}): Omit<Bundle['run'], 'startedAt' | 'workers' | 'totals'> {
  const e = process.env;
  const runUrl = e.GITHUB_RUN_ID && e.GITHUB_REPOSITORY ? `${e.GITHUB_SERVER_URL ?? 'https://github.com'}/${e.GITHUB_REPOSITORY}/actions/runs/${e.GITHUB_RUN_ID}` : null;
  return {
    runUrl: override.runUrl ?? runUrl,
    commitSha: override.commitSha ?? e.GITHUB_SHA ?? git('rev-parse', 'HEAD'),
    branch: override.branch ?? e.GITHUB_REF_NAME ?? git('branch', '--show-current'),
  };
}

function* walkTests(suite: Json, file = ''): Generator<{ spec: Json; test: Json; file: string }> {
  const here = (suite.file as string | undefined) ?? file;
  for (const spec of suite.specs ?? []) for (const test of spec.tests ?? []) yield { spec, test, file: (spec.file as string | undefined) ?? here };
  for (const child of suite.suites ?? []) yield* walkTests(child, here);
}

function deepestFailedStep(steps: Json[] | undefined): string | null {
  let found: string | null = null;
  for (const step of steps ?? []) {
    if (step.error) found = deepestFailedStep(step.steps) ?? (String(step.title) || null);
  }
  return found;
}

/**
 * Resolves an attachment path. The report stores absolute paths into the live test-results folder, which a later run may have
 * overwritten, so the explicitly given results directory is tried first (everything after "test-results" is re-rooted).
 */
function resolveAttachment(original: string | undefined, resultsDir: string): string | null {
  if (!original) return null;
  const parts = original.split(/[\\/]/);
  const i = parts.lastIndexOf('test-results');
  if (i >= 0) {
    const candidate = path.join(resultsDir, ...parts.slice(i + 1));
    if (existsSync(candidate)) return candidate;
  }
  return existsSync(original) ? original : null;
}

/** Repo-relative path when possible, otherwise the path with any user-home segment redacted. */
function displayPath(p: string, redactor: Redactor): string {
  const rel = path.relative(process.cwd(), path.resolve(p));
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return redactor.text(rel.replace(/\\/g, '/'));
  return redactor.text(p.replace(/\\/g, '/'));
}

const kindOf = (name: string): Failure['artifacts'][number]['kind'] =>
  name === 'trace' ? 'trace' : name === 'screenshot' ? 'screenshot' : name === 'video' ? 'video' : name === 'error-context' ? 'error-context' : 'other';

function domExcerpt(file: string, redactor: Redactor): string | null {
  const text = readFileSync(file, 'utf8');
  const i = text.indexOf('# Page snapshot');
  if (i < 0) return null;
  const rest = text.slice(i + '# Page snapshot'.length);
  const next = rest.search(/\n# /);
  return redactor.text(truncate((next < 0 ? rest : rest.slice(0, next)).trim(), 1500));
}

export function collect(options: CollectOptions): Bundle {
  const redactor = createRedactor();
  const warnings: string[] = [];
  const base = { schemaVersion: 1 as const, generatedAt: new Date().toISOString() };
  const meta = runMetadata(options.run);
  const inputs: Array<{ name: string; sha256: string }> = [];

  const finish = (bundle: Bundle): Bundle => {
    const parsed = bundleSchema.parse({ ...bundle, redactions: redactor.counts() });
    mkdirSync(options.outDir, { recursive: true });
    writeFileSync(path.join(options.outDir, 'bundle.json'), `${JSON.stringify(parsed, null, 2)}\n`);
    appendAudit(options.outDir, {
      stage: 'collect',
      actor: 'rca-collector',
      action: `bundle written (${parsed.status}, ${parsed.failures.length} failure(s))`,
      inputs,
      details: { redactions: parsed.redactions, warnings: parsed.warnings },
    });
    return parsed;
  };

  if (!existsSync(options.reportPath)) {
    warnings.push(`Playwright JSON report not found at ${options.reportPath}; no failures could be collected.`);
    return finish({ ...base, run: { ...meta, startedAt: null, workers: null, totals: null }, status: 'NO_REPORT', warnings, redactions: {}, failures: [] });
  }

  const reportText = readFileSync(options.reportPath, 'utf8');
  inputs.push({ name: path.basename(options.reportPath), sha256: sha256(reportText) });
  let report: Json;
  try {
    report = JSON.parse(reportText) as Json;
  } catch {
    warnings.push(`Playwright JSON report at ${options.reportPath} is not valid JSON.`);
    return finish({ ...base, run: { ...meta, startedAt: null, workers: null, totals: null }, status: 'NO_REPORT', warnings, redactions: {}, failures: [] });
  }

  const cleanupByTitle = new Map<string, Array<{ status: string; detail?: string }>>();
  if (existsSync(options.cleanupLogPath)) {
    const text = readFileSync(options.cleanupLogPath, 'utf8');
    inputs.push({ name: path.basename(options.cleanupLogPath), sha256: sha256(text) });
    for (const line of text.split('\n').filter(Boolean)) {
      try {
        const row = JSON.parse(line) as Json;
        const list = cleanupByTitle.get(String(row.test)) ?? [];
        list.push({ status: String(row.status), detail: row.detail ? redactor.text(truncate(String(row.detail), 200)) : undefined });
        cleanupByTitle.set(String(row.test), list);
      } catch {
        warnings.push('A line in the cleanup log could not be parsed and was skipped.');
      }
    }
  }

  const failures: Failure[] = [];
  for (const suite of report.suites ?? []) {
    for (const { spec, test, file } of walkTests(suite)) {
      const status = String(test.status);
      if (status !== 'unexpected' && status !== 'flaky') continue;
      const results = (test.results ?? []) as Json[];
      const last = results[results.length - 1] ?? {};
      const failedResult = [...results].reverse().find((r) => r.status !== 'passed') ?? last;
      const err = ((failedResult.errors ?? [])[0] ?? failedResult.error ?? {}) as Json;
      const title = String(spec.title);
      const idMatch = /^\[((?:AE|FI)-\d{2})\]\[(P\d)\]/.exec(title);

      const artifacts: Failure['artifacts'] = [];
      let tracePath: string | null = null;
      let contextPath: string | null = null;
      for (const a of (failedResult.attachments ?? []) as Json[]) {
        const resolved = resolveAttachment(a.path as string | undefined, options.resultsDir);
        const rel = displayPath(resolved ?? String(a.path ?? a.name), redactor);
        artifacts.push({ kind: kindOf(String(a.name)), path: rel, present: resolved !== null });
        if (a.name === 'trace' && resolved) tracePath = resolved;
        if (a.name === 'error-context' && resolved) contextPath = resolved;
      }

      let facts: TraceFacts | null = null;
      if (tracePath) {
        inputs.push({ name: `trace:${title.slice(0, 40)}`, sha256: sha256(readFileSync(tracePath)) });
        try {
          facts = readTraceFacts(tracePath, options.siteHost, redactor);
          // A trace that does not belong to the recorded result (for example overwritten by a later run) must not be used as evidence.
          const recordedStart = Date.parse(String(failedResult.startTime ?? ''));
          if (facts.wallTime !== null && Number.isFinite(recordedStart) && Math.abs(facts.wallTime - recordedStart) > TRACE_START_TOLERANCE_MS) {
            warnings.push(
              `Trace for "${title.slice(0, 50)}" started ${Math.round(Math.abs(facts.wallTime - recordedStart) / 1000)}s away from the recorded test start; it appears to come from a different execution and was NOT used as evidence.`,
            );
            facts = null;
            const trace = artifacts.find((a) => a.kind === 'trace');
            if (trace) trace.present = false;
          }
        } catch (error) {
          warnings.push(`Trace for "${title.slice(0, 50)}" could not be read: ${(error as Error).message}`);
        }
      } else if (status === 'unexpected') {
        warnings.push(`No trace available for "${title.slice(0, 50)}"; confidence will be reduced.`);
      }

      const location = err.location ? displayPath(String(err.location.file), redactor) + `:${err.location.line}` : null;
      const failingFile = err.location ? displayPath(String(err.location.file), redactor) : null;
      const codeChange =
        status === 'unexpected' && failingFile && typeof err.location?.line === 'number'
          ? codeChangeEvidence({ repoDir: options.repoDir ?? '.', file: failingFile, line: err.location.line, baseline: options.baseline ?? null })
          : null;
      failures.push({
        id: `t-${sha256(`${file}:${title}`).slice(0, 8)}`,
        scenarioId: idMatch?.[1] ?? null,
        risk: idMatch?.[2] ?? null,
        title,
        file: String(file).replace(/\\/g, '/'),
        line: typeof spec.line === 'number' ? spec.line : null,
        project: String(test.projectName ?? ''),
        outcome: status === 'flaky' ? 'flaky' : failedResult.status === 'timedOut' ? 'timedOut' : failedResult.status === 'interrupted' ? 'interrupted' : 'failed',
        attempts: results.length,
        durationMs: Number(failedResult.duration ?? 0),
        error: { message: redactor.text(truncate(stripAnsi(String(err.message ?? 'No error message recorded')), 1500)), location },
        failingStep: deepestFailedStep(failedResult.steps) ?? facts?.failingCall ?? null,
        lastActions: facts?.lastActions ?? [],
        annotations: ((test.annotations ?? []) as Json[])
          .filter((a) => a.type !== 'tag')
          .map((a) => ({ type: String(a.type), description: a.description ? redactor.text(String(a.description)) : undefined })),
        network: facts?.network ?? [],
        consoleErrors: facts?.consoleErrors ?? [],
        domExcerpt: contextPath ? domExcerpt(contextPath, redactor) : null,
        artifacts,
        cleanup: cleanupByTitle.get(title) ?? [],
        codeChange: codeChange ? { ...codeChange, subject: codeChange.subject ? redactor.text(truncate(codeChange.subject, 120)) : null, previousLine: codeChange.previousLine ? redactor.text(truncate(codeChange.previousLine, 200)) : null, currentLine: codeChange.currentLine ? redactor.text(truncate(codeChange.currentLine, 200)) : null } : null,
        rerun: null,
      });
    }
  }

  const stats = report.stats as Json | undefined;
  return finish({
    ...base,
    run: {
      ...meta,
      startedAt: stats?.startTime ?? null,
      workers: report.config?.metadata?.actualWorkers ?? null,
      totals: stats ? { expected: stats.expected ?? 0, unexpected: stats.unexpected ?? 0, flaky: stats.flaky ?? 0, skipped: stats.skipped ?? 0 } : null,
    },
    status: failures.length === 0 ? 'NO_FAILURES' : 'OK',
    warnings,
    redactions: {},
    failures,
  });
}
