import path from 'node:path';
import { recordReview } from './review';
import type { Approval, RcaCategory } from './schema';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const outDir = arg('out') ?? path.join('reports', 'rca');
const decision = arg('decision') as Approval['decision'] | undefined;
const id = arg('id');
const reviewer = arg('reviewer');
const note = arg('note');

if (!id || !decision || !reviewer || !note || !['APPROVED', 'REJECTED', 'CHANGES_REQUESTED'].includes(decision)) {
  console.error('Usage: npm run rca:review -- --id <rcaId> --decision APPROVED|REJECTED|CHANGES_REQUESTED --reviewer "<your name>" --note "<why>" [--override <CATEGORY>] [--out <dir>]');
  process.exit(2);
}

try {
  const a = recordReview(outDir, { rcaId: id, decision, reviewer, note, overrideClassification: arg('override') as RcaCategory | undefined });
  console.log(`rca:review → ${a.decision} recorded for ${a.rcaId} by ${a.reviewer}. Report regenerated.`);
} catch (error) {
  console.error(`rca:review refused: ${(error as Error).message}`);
  process.exit(1);
}
