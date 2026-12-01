import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { env } from '../../config/env';
import { appendAudit } from './audit';
import { RUBRIC } from './classify';
import { loadPolicy, rerunEligibility, type RcaPolicy } from './policy';
import { bundleSchema, rerunFileSchema, type Failure, type RerunFile } from './schema';

export interface RerunDeps {
  /** Is the site answering normally right now? A re-run during an outage proves nothing and adds load. */
  health(): Promise<{ healthy: boolean; detail: string }>;
  /** Executes exactly one test once, in isolation. */
  execute(f: Failure, attempt: number, outDir: string): { ran: boolean; passed: boolean; detail: string };
}

export async function siteHealth(): Promise<{ healthy: boolean; detail: string }> {
  try {
    const res = await fetch(`${env.baseURL}/api/productsList`, { signal: AbortSignal.timeout(15_000) });
    const text = await res.text();
    // The site answers HTTP 200 for documented cases and puts the real status in the body (assumptions-log V-04).
    if (res.status === 200 && /"responseCode":\s*200/.test(text)) return { healthy: true, detail: 'GET /api/productsList answered HTTP 200 with responseCode 200' };
    return { healthy: false, detail: `GET /api/productsList answered HTTP ${res.status} without a valid body` };
  } catch (error) {
    return { healthy: false, detail: `GET /api/productsList failed: ${(error as Error).message}` };
  }
}

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Runs one test through the Playwright CLI. Safety properties:
 * - the argument list is an array and no shell is used, so test titles cannot be interpreted as commands;
 * - the file must match the policy allowlist and the project must be allowed;
 * - reporter and output are redirected, so the evidence of the original run is never overwritten;
 * - one worker, no Playwright retries.
 */
export function playwrightExecute(policy: RcaPolicy) {
  return (f: Failure, attempt: number, outDir: string): { ran: boolean; passed: boolean; detail: string } => {
    if (!new RegExp(policy.rerun.allowedFilePattern).test(f.file) || !policy.rerun.allowedProjects.includes(f.project) || !existsSync(f.file)) {
      return { ran: false, passed: false, detail: `Refused: ${f.file} (${f.project}) is outside the re-run allowlist.` };
    }
    const attemptDir = path.join(outDir, 'rerun', `${f.id}-attempt${attempt}`);
    mkdirSync(attemptDir, { recursive: true });
    const jsonFile = path.join(attemptDir, 'result.json');
    const cli = require.resolve('@playwright/test/cli');
    const args = [cli, 'test', f.file, '--project', f.project, '--grep', escapeRegExp(f.title), '--workers=1', '--retries=0', '--reporter=json', '--output', path.join(attemptDir, 'test-results')];
    const result = spawnSync(process.execPath, args, { env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_NAME: jsonFile }, encoding: 'utf8', timeout: 5 * 60_000 });
    if (!existsSync(jsonFile)) return { ran: false, passed: false, detail: `No result file produced (exit ${result.status}).` };
    const stats = (JSON.parse(readFileSync(jsonFile, 'utf8')) as { stats?: { expected?: number; unexpected?: number; flaky?: number } }).stats ?? {};
    const total = (stats.expected ?? 0) + (stats.unexpected ?? 0) + (stats.flaky ?? 0);
    if (total !== 1) return { ran: false, passed: false, detail: `Expected exactly 1 matching test, found ${total}.` };
    return { ran: true, passed: (stats.expected ?? 0) === 1, detail: (stats.expected ?? 0) === 1 ? 'passed' : 'failed again' };
  };
}

/**
 * Bounded isolated re-runs of eligible failures with fresh test data (every run creates its own unique account).
 * Checkout/payment scenarios are skipped by policy (decision H-14, option B) and recorded as such.
 */
export async function rerun(outDir: string, deps?: Partial<RerunDeps>, policy: RcaPolicy = loadPolicy()): Promise<RerunFile> {
  const bundle = bundleSchema.parse(JSON.parse(readFileSync(path.join(outDir, 'bundle.json'), 'utf8')));
  const health = deps?.health ?? siteHealth;
  const execute = deps?.execute ?? playwrightExecute(policy);
  const results: RerunFile['results'] = {};
  let executed = 0;

  for (const f of bundle.failures) {
    const eligibility = rerunEligibility(f, policy);
    if (!eligibility.eligible) {
      results[f.id] = { attempts: 0, passed: 0, skippedReason: eligibility.reason };
      appendAudit(outDir, { stage: 'rerun', actor: 'rca-rerun', action: `skipped ${f.scenarioId ?? f.id}: ${eligibility.code}`, details: { reason: eligibility.reason } });
      continue;
    }
    if (executed >= policy.rerun.maxTotalReruns) {
      results[f.id] = { attempts: 0, passed: 0, skippedReason: `Run budget exhausted (maxTotalReruns=${policy.rerun.maxTotalReruns}).` };
      appendAudit(outDir, { stage: 'rerun', actor: 'rca-rerun', action: `skipped ${f.scenarioId ?? f.id}: budget`, details: {} });
      continue;
    }
    if (policy.rerun.requireHealthyBeforeRerun) {
      const h = await health();
      if (!h.healthy) {
        results[f.id] = { attempts: 0, passed: 0, skippedReason: `Site health check failed before re-run: ${h.detail}` };
        appendAudit(outDir, { stage: 'rerun', actor: 'rca-rerun', action: `skipped ${f.scenarioId ?? f.id}: unhealthy site`, details: { detail: h.detail } });
        continue;
      }
    }
    let attempts = 0;
    let passed = 0;
    let skippedReason: string | undefined;
    for (let attempt = 1; attempt <= policy.rerun.maxAttemptsPerTest && executed < policy.rerun.maxTotalReruns; attempt++) {
      const outcome = execute(f, attempt, outDir);
      appendAudit(outDir, { stage: 'rerun', actor: 'rca-rerun', action: `${f.scenarioId ?? f.id} attempt ${attempt}: ${outcome.ran ? outcome.detail : 'not executed'}`, details: { ran: outcome.ran, detail: outcome.detail } });
      if (!outcome.ran) {
        skippedReason = outcome.detail;
        break;
      }
      executed++;
      attempts++;
      if (outcome.passed) {
        passed++;
        // Two passes are what the confidence rubric asks for (decision H-20); more would only add site traffic.
        if (passed >= RUBRIC.rerunsForBonus) break;
      }
    }
    results[f.id] = attempts > 0 ? { attempts, passed } : { attempts: 0, passed: 0, skippedReason: skippedReason ?? 'No attempt was executed.' };
  }

  const file = rerunFileSchema.parse({ generatedAt: new Date().toISOString(), results });
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, 'rerun.json'), `${JSON.stringify(file, null, 2)}\n`);
  return file;
}
