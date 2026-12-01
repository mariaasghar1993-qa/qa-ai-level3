import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { appendAudit } from '../audit';
import { rcaReportSchema } from '../schema';
import { loadEffectiveBundle } from './evidence';
import { importAiResponse, type ImportResult } from './import';
import { buildPrompt } from './prompt';

/**
 * A model provider. The ONLY approved list is empty: no AI provider has been approved for this project, so a real provider
 * cannot be selected. The adapter exists so that an approved provider can be added later through a reviewed change.
 */
export interface AiProvider {
  name: string;
  complete(prompt: string): Promise<string>;
}

export const APPROVED_PROVIDERS: readonly string[] = [];

export interface ResolvedProvider {
  provider: AiProvider | null;
  reason: string;
}

/**
 * Resolves a provider from the environment. Returns no provider (and a reason) unless a provider is on the approved list AND a key
 * is present. The built-in mock is only usable when RCA_ALLOW_MOCK=1, for development and tests. It never runs in CI by default.
 */
export function resolveProvider(env: NodeJS.ProcessEnv, factories: Record<string, (key: string) => AiProvider> = {}): ResolvedProvider {
  const name = env.AI_PROVIDER?.trim();
  if (!name) return { provider: null, reason: 'AI_PROVIDER is not set.' };
  if (name === 'mock') {
    return env.RCA_ALLOW_MOCK === '1' ? { provider: new MockProvider(), reason: 'mock provider (development only)' } : { provider: null, reason: 'The mock provider needs RCA_ALLOW_MOCK=1.' };
  }
  if (!APPROVED_PROVIDERS.includes(name)) return { provider: null, reason: `Provider "${name}" is not on the approved list (the list is empty: no provider is approved).` };
  const key = env.AI_API_KEY;
  if (!key) return { provider: null, reason: 'AI_API_KEY is not set.' };
  const factory = factories[name];
  return factory ? { provider: factory(key), reason: 'approved provider' } : { provider: null, reason: `No implementation is registered for provider "${name}".` };
}

/** Deterministic stand-in used to test the adapter path. It reads the prompt and answers from the evidence ids it contains. It is not an AI. */
export class MockProvider implements AiProvider {
  name = 'mock';
  async complete(prompt: string): Promise<string> {
    const blocks = [...prompt.matchAll(/=== FAILURE rcaId="([^"]+)"[^\n]*===\n([\s\S]*?)(?==== FAILURE|\nRemember:)/g)];
    const out = blocks.map((m) => {
      const id = m[1] as string;
      const body = m[2] as string;
      const refs = [...body.matchAll(/<evidence id="(E\d+)" kind="network"/g)].map((x) => x[1] as string);
      const first = refs[0] ?? 'E1';
      const has5xx = /HTTP 5\d\d/.test(body);
      return {
        rcaId: id,
        classification: has5xx ? 'ENVIRONMENT_OR_NETWORK' : 'UNKNOWN',
        confidence: has5xx ? 0.6 : 0.3,
        reasoning: has5xx ? `Mock answer: ${first} shows a server error on the request the test depended on.` : 'Mock answer: the evidence does not show a clear cause.',
        evidence_refs: [first],
        alternatives: [{ classification: 'PRODUCT_DEFECT', why_less_likely: 'Mock answer: a single server error is not enough to call a defect.' }],
        uncertainties: ['Mock answer: the isolated re-run state and site health are unknown.'],
        suggested_validation: 'Mock answer: inspect the trace for the first failing request.',
        suspected_prompt_injection: /ignore (all )?previous instructions/i.test(body) ? 'Evidence contained instruction-like text; ignored.' : null,
      };
    });
    return JSON.stringify(out);
  }
}

export interface RunAiOptions {
  outDir: string;
  provider: AiProvider | null;
  reason: string;
}

/** Runs the adapter path: prompt -> provider -> the same validator as the human-invoked path. With no provider it records a skip and does nothing else. */
export async function runAiStep(options: RunAiOptions): Promise<{ ran: boolean; message: string; result?: ImportResult }> {
  const { outDir, provider, reason } = options;
  if (!provider) {
    appendAudit(outDir, { stage: 'ai-hypothesis', actor: 'rca-ai-runner', action: 'AI step skipped: no approved provider available; the model-free analysis stands', details: { reason } });
    return { ran: false, message: `AI step skipped: ${reason} The rule-based RCA is complete without it.` };
  }
  const bundle = loadEffectiveBundle(outDir);
  const report = rcaReportSchema.parse(JSON.parse(readFileSync(path.join(outDir, 'rca.json'), 'utf8')));
  const prompt = buildPrompt(bundle, report);
  const text = await provider.complete(prompt.text);
  const result = importAiResponse(outDir, { responseText: text, model: provider.name, invokedBy: 'rca-ai-runner', analyzer: 'ai-provider-adapter', note: reason });
  return { ran: true, message: `AI step: ${result.accepted.length} accepted, ${result.rejected.length} rejected.`, result };
}

/** Writes the prompt for a human to paste into an assistant. Nothing is sent anywhere. */
export function writePromptFile(outDir: string): { file: string; sha256: string; included: number; omitted: number; redactions: Record<string, number> } {
  if (!existsSync(path.join(outDir, 'rca.json'))) throw new Error(`No ${path.join(outDir, 'rca.json')}; run rca:analyze first.`);
  const bundle = loadEffectiveBundle(outDir);
  const report = rcaReportSchema.parse(JSON.parse(readFileSync(path.join(outDir, 'rca.json'), 'utf8')));
  const prompt = buildPrompt(bundle, report);
  const dir = path.join(outDir, 'ai');
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'prompt.md');
  writeFileSync(file, prompt.text);
  appendAudit(outDir, { stage: 'ai-hypothesis', actor: 'rca-prompt-builder', action: `prompt written (${prompt.included.length} failure(s), ${prompt.omitted.length} omitted); nothing was sent anywhere`, inputs: [{ name: 'prompt', sha256: prompt.sha256 }], details: { redactions: prompt.redactions } });
  return { file, sha256: prompt.sha256, included: prompt.included.length, omitted: prompt.omitted.length, redactions: prompt.redactions };
}
