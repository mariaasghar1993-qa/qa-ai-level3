import path from 'node:path';
import { writeProposals } from './proposals';

const i = process.argv.indexOf('--out');
const outDir = i >= 0 && process.argv[i + 1] ? (process.argv[i + 1] as string) : path.join('reports', 'rca');

try {
  const files = writeProposals(outDir);
  console.log(`rca:propose → ${files.length} proposal brief(s) written under ${outDir}/proposals. Nothing was applied to the repository.`);
} catch (error) {
  console.error(`rca:propose could not run: ${(error as Error).message}`);
}
