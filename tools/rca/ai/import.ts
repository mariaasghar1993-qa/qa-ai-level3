import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { appendAudit } from '../audit';
import { RUBRIC } from '../classify';
import { rerunEligibility } from '../policy';
import { createRedactor, sha256 } from '../redact';
import { aiHypothesesFileSchema, aiHypothesisSchema, rcaReportSchema, type AiHypothesesFile, type AiHypothesis } from '../schema';
import { buildEvidence, loadEffectiveBundle } from './evidence';
import { buildPrompt } from './prompt';

const MAX_RESPONSE_BYTES = 40 * 1024;
const AUTOMATED_NAME = /^(ai|bot|auto|automated|copilot|claude|gpt|rca|rca-?agent|deterministic|system|ci|github-?actions)\b/i;

export interface ImportOptions {
  /** Raw text of the AI answer (JSON, possibly inside a code fence). */
  responseText: string;
  model: string;
  /** The named human who ran the assistant. For the adapter this is "rca-ai-runner". */
  invokedBy: string;
  analyzer: 'ai-human-invoked' | 'ai-provider-adapter';
  note?: string;
}

export interface ImportResult {
  accepted: AiHypothesis[];
  rejected: Array<{ rcaId: string; reason: string }>;
  file: string | null;
}

function parseJsonArray(text: string): unknown[] {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const raw = (fenced ? fenced[1] : text)?.trim() ?? '';
  const parsed: unknown = JSON.parse(raw);
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { hypotheses?: unknown }).hypotheses)) return (parsed as { hypotheses: unknown[] }).hypotheses;
  throw new Error('The answer must be a JSON array of hypotheses.');
}

/**
 * Validates an AI answer and stores the accepted hypotheses in `<out>/ai/hypotheses.json`.
 * Accepted hypotheses are advisory: they are shown next to the rule-based result and never change it.
 * Refuses: unparseable or oversized answers, personal or secret-like content, invented evidence ids, unknown records,
 * confidence above the rubric ceilings, and advice to re-run a policy-excluded scenario.
 */
export function importAiResponse(outDir: string, options: ImportOptions): ImportResult {
  if (options.analyzer === 'ai-human-invoked' && AUTOMATED_NAME.test(options.invokedBy.trim())) {
    throw new Error(`invokedBy "${options.invokedBy}" looks like an automated actor; a named human must run the assistant.`);
  }
  if (Buffer.byteLength(options.responseText) > MAX_RESPONSE_BYTES) throw new Error(`The answer is larger than ${MAX_RESPONSE_BYTES} bytes.`);

  const bundle = loadEffectiveBundle(outDir);
  const report = rcaReportSchema.parse(JSON.parse(readFileSync(path.join(outDir, 'rca.json'), 'utf8')));
  const prompt = buildPrompt(bundle, report);

  const responseSha = sha256(options.responseText);
  const rejected: ImportResult['rejected'] = [];
  const accepted: AiHypothesis[] = [];

  const finish = (): ImportResult => {
    const aiDir = path.join(outDir, 'ai');
    mkdirSync(aiDir, { recursive: true });
    let file: string | null = null;
    if (accepted.length > 0) {
      const content: AiHypothesesFile = aiHypothesesFileSchema.parse({
        schemaVersion: 1,
        generatedAt: new Date().toISOString(),
        provenance: { analyzer: options.analyzer, model: options.model, invokedBy: options.invokedBy, note: options.note },
        promptSha256: prompt.sha256,
        hypotheses: accepted,
      });
      file = path.join(aiDir, 'hypotheses.json');
      writeFileSync(file, `${JSON.stringify(content, null, 2)}\n`);
    }
    writeFileSync(path.join(aiDir, 'rejected.json'), `${JSON.stringify(rejected, null, 2)}\n`);
    appendAudit(outDir, {
      stage: 'ai-hypothesis',
      actor: options.analyzer === 'ai-human-invoked' ? options.invokedBy : 'rca-ai-runner',
      action: `AI answer imported: ${accepted.length} accepted, ${rejected.length} rejected`,
      inputs: [
        { name: 'prompt', sha256: prompt.sha256 },
        { name: 'response', sha256: responseSha },
      ],
      details: { model: options.model, analyzer: options.analyzer, accepted: accepted.map((h) => h.rcaId), rejected, promptRedactions: prompt.redactions },
    });
    return { accepted, rejected, file };
  };

  // Personal or secret-like content in the answer is refused outright.
  const redactor = createRedactor();
  redactor.text(options.responseText);
  const hits = redactor.counts();
  if (Object.keys(hits).length > 0) {
    rejected.push({ rcaId: '*', reason: `The answer contains personal or secret-like content (${Object.keys(hits).join(', ')}) and was refused as a whole.` });
    return finish();
  }

  let items: unknown[];
  try {
    items = parseJsonArray(options.responseText);
  } catch (error) {
    rejected.push({ rcaId: '*', reason: `The answer is not valid JSON: ${(error as Error).message}` });
    return finish();
  }

  for (const item of items) {
    const rcaIdGuess = typeof (item as { rcaId?: unknown })?.rcaId === 'string' ? (item as { rcaId: string }).rcaId : '?';
    const parsed = aiHypothesisSchema.safeParse(item);
    if (!parsed.success) {
      rejected.push({ rcaId: rcaIdGuess, reason: `Schema violation: ${parsed.error.issues[0]?.path.join('.') ?? ''} ${parsed.error.issues[0]?.message ?? ''}`.trim() });
      continue;
    }
    const h = parsed.data;
    const record = report.records.find((r) => r.rcaId === h.rcaId);
    const failure = record ? bundle.failures.find((f) => f.id === record.test_id) : undefined;
    if (!record || !failure) {
      rejected.push({ rcaId: h.rcaId, reason: 'Unknown rcaId: no such record in this analysis.' });
      continue;
    }
    if (!prompt.evidenceIds[h.rcaId]) {
      rejected.push({ rcaId: h.rcaId, reason: 'This record was not part of the prompt.' });
      continue;
    }
    const known = new Set(buildEvidence(failure).map((e) => e.id));
    const invented = h.evidence_refs.filter((r) => !known.has(r));
    if (invented.length > 0) {
      rejected.push({ rcaId: h.rcaId, reason: `Cites evidence that was not in the prompt: ${invented.join(', ')}.` });
      continue;
    }
    if (h.confidence > RUBRIC.globalCap) {
      rejected.push({ rcaId: h.rcaId, reason: `Confidence ${h.confidence} is above the ceiling ${RUBRIC.globalCap}.` });
      continue;
    }
    const reproduced = failure.rerun !== null && failure.rerun.attempts > 0 && failure.rerun.passed === 0;
    if (h.classification === 'PRODUCT_DEFECT' && h.confidence > RUBRIC.capWithoutRerun.PRODUCT_DEFECT! && !reproduced) {
      rejected.push({ rcaId: h.rcaId, reason: `PRODUCT_DEFECT above ${RUBRIC.capWithoutRerun.PRODUCT_DEFECT} requires a reproduced isolated re-run, which does not exist for this failure.` });
      continue;
    }
    if (!rerunEligibility(failure).eligible && /\bre-?run|run (it|the test) again|retry the test\b/i.test(h.suggested_validation) && !/\b(do not|don't|not|never|manual)\b/i.test(h.suggested_validation)) {
      rejected.push({ rcaId: h.rcaId, reason: 'Suggests re-running a scenario that policy excludes from automatic re-runs (decision H-14).' });
      continue;
    }
    if (/\b(remove|delete|skip|disable|loosen)\b[^.]{0,40}\bassertion|raise[^.]{0,20}timeout|increase[^.]{0,20}timeout/i.test(h.suggested_validation + h.reasoning)) {
      rejected.push({ rcaId: h.rcaId, reason: 'Suggests weakening assertions or raising timeouts, which the project forbids without evidence.' });
      continue;
    }
    accepted.push(h);
  }
  return finish();
}

export function readAiHypotheses(outDir: string): AiHypothesesFile | null {
  const file = path.join(outDir, 'ai', 'hypotheses.json');
  if (!existsSync(file)) return null;
  return aiHypothesesFileSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
}
