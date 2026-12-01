import path from 'node:path';
import { analyze } from './analyze';
import { resolveProvider, runAiStep } from './ai/provider';

const i = process.argv.indexOf('--out');
const outDir = i >= 0 && process.argv[i + 1] ? (process.argv[i + 1] as string) : path.join('reports', 'rca');

// Never fails the pipeline. With no approved provider (the current situation) it records a skip and the rule-based RCA stands.
(async () => {
  try {
    const { provider, reason } = resolveProvider(process.env);
    const outcome = await runAiStep({ outDir, provider, reason });
    if (outcome.ran) analyze(outDir);
    console.log(`rca:ai → ${outcome.message}`);
  } catch (error) {
    console.error(`rca:ai could not run: ${(error as Error).message}`);
  }
})();
