import { readFileSync } from 'node:fs';
import path from 'node:path';
import { analyze } from './analyze';
import { importAiResponse } from './ai/import';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const outDir = arg('out') ?? path.join('reports', 'rca');
const response = arg('response');
const model = arg('model');
const by = arg('by');

if (!response || !model || !by) {
  console.error('Usage: npm run rca:ai-import -- --response <file.json> --model "<model name>" --by "<your name>" [--note "<text>"] [--out <dir>]');
  process.exit(2);
}

try {
  const result = importAiResponse(outDir, { responseText: readFileSync(response, 'utf8'), model, invokedBy: by, analyzer: 'ai-human-invoked', note: arg('note') });
  analyze(outDir);
  console.log(`rca:ai-import → ${result.accepted.length} accepted, ${result.rejected.length} rejected. Report regenerated; AI hypotheses are shown as UNREVIEWED and do not change the classification.`);
  for (const r of result.rejected) console.log(`  rejected ${r.rcaId}: ${r.reason}`);
} catch (error) {
  console.error(`rca:ai-import refused: ${(error as Error).message}`);
  process.exit(1);
}
