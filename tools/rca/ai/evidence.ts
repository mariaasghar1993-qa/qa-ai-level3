import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createRedactor, truncate } from '../redact';
import { bundleSchema, rerunFileSchema, type Bundle, type Failure } from '../schema';
import { rerunEligibility } from '../policy';

/**
 * The bundle as the analysis sees it: bundle.json with re-run results (rerun.json) merged in.
 * The prompt builder, the importer and the adapter all use this, so evidence ids are identical everywhere.
 */
export function loadEffectiveBundle(outDir: string): Bundle {
  const bundle = bundleSchema.parse(JSON.parse(readFileSync(path.join(outDir, 'bundle.json'), 'utf8')));
  const rerunPath = path.join(outDir, 'rerun.json');
  if (!existsSync(rerunPath)) return bundle;
  const rerun = rerunFileSchema.parse(JSON.parse(readFileSync(rerunPath, 'utf8')));
  return { ...bundle, failures: bundle.failures.map((f) => ({ ...f, rerun: rerun.results[f.id] ?? f.rerun })) };
}

export interface EvidenceItem {
  id: string;
  kind: 'error' | 'step' | 'network' | 'console' | 'annotation' | 'cleanup' | 'rerun' | 'policy' | 'dom' | 'code-change';
  text: string;
  /** DOM and console text come from the site and are untrusted. Everything is treated as data anyway. */
  untrusted: boolean;
}

/** Hard limits that keep prompts small and bound what can leave the machine. */
export const LIMITS = { maxFailuresPerPrompt: 5, maxBytesPerFailure: 8 * 1024, maxNetwork: 8, maxConsole: 3, maxDomChars: 600 };

/**
 * Builds the numbered evidence list for one failure. The ids are deterministic, so the same bundle always produces the same ids:
 * the importer recomputes them to reject any evidence id an AI invented.
 */
export function buildEvidence(f: Failure): EvidenceItem[] {
  const redactor = createRedactor();
  const items: EvidenceItem[] = [];
  const add = (kind: EvidenceItem['kind'], text: string, untrusted = false, maxChars = 400): void => {
    items.push({ id: `E${items.length + 1}`, kind, text: redactor.text(truncate(text, maxChars)), untrusted });
  };

  add('error', `${f.error.message.split('\n')[0] ?? ''}${f.error.location ? ` (${f.error.location})` : ''}`, true);
  if (f.failingStep) add('step', `Failing step: ${f.failingStep}`);

  const interesting = f.network.filter((n) => n.status >= 400 || n.status <= 0);
  for (const n of interesting.slice(-LIMITS.maxNetwork)) {
    add('network', `${n.method} ${n.target} -> HTTP ${n.status}${n.beforeFailure ? ' (before the failing assertion)' : ' (after the failing assertion)'}${n.bodyExcerpt ? `; body: ${n.bodyExcerpt}` : ''}`, true);
  }
  for (const c of f.consoleErrors.slice(0, LIMITS.maxConsole)) add('console', `console ${c.level}: ${c.text}`, true);
  const retries = f.annotations.filter((a) => a.type === 'site-503-retry').length;
  if (retries > 0) add('annotation', `${retries} earlier HTTP 503 answer(s) were retried by the client in this test.`);
  for (const a of f.annotations.filter((x) => x.type === 'fault-injection')) add('annotation', `Test annotation fault-injection: ${a.description ?? ''}`);
  const marked = f.network.find((n) => n.injectedMarker);
  if (marked) add('network', `The response to ${marked.method} ${marked.target} (HTTP ${marked.status}) carries the header x-fault-injection: ${marked.injectedMarker}, i.e. it was produced by the test's own interception.`);
  if (f.codeChange && f.codeChange.status !== 'UNAVAILABLE') {
    const c = f.codeChange;
    add('code-change', `${c.detail}${c.subject ? ` Commit message: "${c.subject}".` : ''}${c.previousLine && c.currentLine ? ` Baseline line: \`${c.previousLine}\`; current line: \`${c.currentLine}\`.` : ''}`, false, 900);
  }
  if (f.cleanup.length > 0) add('cleanup', `Cleanup after the test: ${f.cleanup.map((c) => c.status).join(', ')}`);
  if (f.rerun) add('rerun', f.rerun.attempts > 0 ? `Isolated re-run: ${f.rerun.passed}/${f.rerun.attempts} passed.` : `Isolated re-run not performed: ${f.rerun.skippedReason ?? 'skipped'}`);
  const eligibility = rerunEligibility(f);
  add('policy', `Re-run eligibility: ${eligibility.eligible ? 'eligible' : `NOT eligible (${eligibility.code})`}`);
  if (f.domExcerpt) add('dom', `Page snapshot excerpt: ${f.domExcerpt.replace(/\s+/g, ' ').slice(0, LIMITS.maxDomChars)}`, true);
  return items;
}
