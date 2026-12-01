import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { Failure } from './schema';

export const policySchema = z.object({
  rerun: z.object({
    maxAttemptsPerTest: z.number().int().min(1).max(3),
    maxTotalReruns: z.number().int().min(1).max(10),
    requireHealthyBeforeRerun: z.boolean(),
    allowedProjects: z.array(z.string()),
    allowedFilePattern: z.string(),
    excludedScenarios: z.array(z.string()),
    excludedUrlPatterns: z.array(z.string()),
  }),
});
export type RcaPolicy = z.infer<typeof policySchema>;

/** Used when config/rca-policy.json is absent. Deliberately the strict setting: checkout/payment flows are never re-run automatically. */
export const DEFAULT_POLICY: RcaPolicy = {
  rerun: {
    maxAttemptsPerTest: 2,
    maxTotalReruns: 6,
    requireHealthyBeforeRerun: true,
    allowedProjects: ['ui', 'api', 'integration', 'fi'],
    allowedFilePattern: '^tests/(ui|api|integration|fault-injection)/[A-Za-z0-9_.-]+\\.spec\\.ts$',
    excludedScenarios: ['AE-15', 'AE-17'],
    excludedUrlPatterns: ['/payment', '/payment_done', '/download_invoice'],
  },
};

export function loadPolicy(file = path.join('config', 'rca-policy.json')): RcaPolicy {
  if (!existsSync(file)) return DEFAULT_POLICY;
  const parsed = policySchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
  if (!parsed.success) throw new Error(`Invalid RCA policy ${file}: ${parsed.error.message}`);
  return parsed.data;
}

export interface Eligibility {
  eligible: boolean;
  /** Machine-readable cause, used to label the verification state. */
  code: 'ELIGIBLE' | 'POLICY_EXCLUDED_SCENARIO' | 'POLICY_EXCLUDED_URL' | 'NOT_ALLOWED' | 'ALREADY_RETRIED' | 'INJECTED_FAULT';
  reason: string;
}

/**
 * Decides whether a failing test may be re-executed automatically.
 * Decision H-14 (Option B): checkout/payment flows are excluded until it can be verified whether an order exists after a 5xx.
 */
export function rerunEligibility(f: Failure, policy: RcaPolicy = loadPolicy()): Eligibility {
  const p = policy.rerun;
  if (f.annotations.some((a) => a.type === 'fault-injection' && /network/i.test(a.description ?? ''))) {
    return { eligible: false, code: 'INJECTED_FAULT', reason: 'The test declares a deliberate network fault injection; a re-run would fail again by design and only add site traffic.' };
  }
  if (f.scenarioId && p.excludedScenarios.includes(f.scenarioId)) {
    return { eligible: false, code: 'POLICY_EXCLUDED_SCENARIO', reason: `${f.scenarioId} is a checkout/payment scenario. Automatic re-runs are excluded until it can be verified whether an order was created after a 5xx response (decision H-14, option B).` };
  }
  const touched = [...f.network.map((n) => n.target), ...f.lastActions.map((a) => a.target ?? '')].find((t) => p.excludedUrlPatterns.some((pat) => t.includes(pat)));
  if (touched) return { eligible: false, code: 'POLICY_EXCLUDED_URL', reason: `The failing flow touched ${touched.split('?')[0]}, a non-idempotent checkout/payment URL; automatic re-runs are excluded (decision H-14, option B).` };
  if (!p.allowedProjects.includes(f.project) || !new RegExp(p.allowedFilePattern).test(f.file)) {
    return { eligible: false, code: 'NOT_ALLOWED', reason: `Test file or project is outside the re-run allowlist (${f.project}, ${f.file}).` };
  }
  if (f.outcome === 'flaky') return { eligible: false, code: 'ALREADY_RETRIED', reason: 'The test already passed on a Playwright retry; that retry is the re-execution evidence.' };
  return { eligible: true, code: 'ELIGIBLE', reason: 'Eligible for a bounded isolated re-run with fresh test data.' };
}
