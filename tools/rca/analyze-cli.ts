import path from 'node:path';
import { analyze } from './analyze';

const i = process.argv.indexOf('--out');
const outDir = i >= 0 && process.argv[i + 1] ? (process.argv[i + 1] as string) : path.join('reports', 'rca');

// Like rca:collect, this stage never fails the pipeline: the original test result stays authoritative.
try {
  const report = analyze(outDir);
  console.log(`rca:analyze → ${report.records.length} record(s) (${JSON.stringify(report.totals.byClassification)}). Written to ${outDir}/rca.json and rca.md. All are pending human review.`);
} catch (error) {
  console.error(`rca:analyze could not produce a report: ${(error as Error).message}`);
}
