import path from 'node:path';
import { rerun } from './rerun';

const i = process.argv.indexOf('--out');
const outDir = i >= 0 && process.argv[i + 1] ? (process.argv[i + 1] as string) : path.join('reports', 'rca');

// Never fails the pipeline. A missing bundle or a refused re-run is reported, not thrown.
rerun(outDir)
  .then((file) => {
    const rows = Object.entries(file.results).map(([id, r]) => `  ${id}: ${r.skippedReason ? `skipped (${r.skippedReason})` : `${r.passed}/${r.attempts} passed`}`);
    console.log(`rca:rerun → ${rows.length} failure(s) considered. Written to ${outDir}/rerun.json\n${rows.join('\n')}\nRun rca:analyze again to merge the results.`);
  })
  .catch((error: Error) => console.error(`rca:rerun could not run: ${error.message}`));
