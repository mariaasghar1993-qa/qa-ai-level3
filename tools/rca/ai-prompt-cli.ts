import path from 'node:path';
import { writePromptFile } from './ai/provider';

const i = process.argv.indexOf('--out');
const outDir = i >= 0 && process.argv[i + 1] ? (process.argv[i + 1] as string) : path.join('reports', 'rca');

try {
  const r = writePromptFile(outDir);
  console.log(`rca:prompt → ${r.file}\n  ${r.included} failure(s) included, ${r.omitted} omitted (limit), redactions: ${JSON.stringify(r.redactions)}\n  Nothing was sent anywhere. Open the file, paste it into the assistant (Copilot chat), save the JSON answer, then run:\n  npm run rca:ai-import -- --response <file> --model "<model name>" --by "<your name>"`);
} catch (error) {
  console.error(`rca:prompt could not run: ${(error as Error).message}`);
  process.exit(1);
}
