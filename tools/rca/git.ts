import { execFileSync } from 'node:child_process';
import type { CodeChange } from './schema';

/** Runs git without a shell. Arguments are an array, so file names and revisions can never be interpreted as commands. */
function git(repoDir: string, args: string[]): { ok: boolean; out: string } {
  try {
    return { ok: true, out: execFileSync('git', ['-C', repoDir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 15_000 }).replace(/\r?\n$/, '') };
  } catch {
    return { ok: false, out: '' };
  }
}

const unavailable = (detail: string, file: string | null, line: number | null, baseline: string | null): CodeChange => ({
  status: 'UNAVAILABLE', detail, file, line, commit: null, subject: null, authorDate: null, previousLine: null, currentLine: null, baseline,
});

/** Revision names are passed to git as data; anything that could be read as an option is refused. */
const SAFE_REV = /^[A-Za-z0-9][A-Za-z0-9._/~^-]{0,99}$/;

/**
 * Answers one question about the failing line: did it change after the known-good baseline revision?
 * It reports facts only (commit, date, old and new text). Whether the change is the cause is the analyzer's and the reviewer's judgement.
 */
export function codeChangeEvidence(options: { repoDir: string; file: string; line: number; baseline: string | null }): CodeChange {
  const { repoDir, file, line } = options;
  const baseline = options.baseline;
  if (!baseline) return unavailable('No baseline revision was given (--baseline or RCA_BASELINE), so a code change cannot be told apart from older code.', file, line, null);
  if (!SAFE_REV.test(baseline)) return unavailable('The baseline revision is not a plain revision name and was not used.', file, line, null);
  if (!/^[A-Za-z0-9_./-]+$/.test(file) || file.includes('..')) return unavailable('The failing file path is not a plain repository path.', null, line, baseline);
  if (git(repoDir, ['rev-parse', '--is-inside-work-tree']).out !== 'true') return unavailable('Not inside a git work tree.', file, line, baseline);
  if (git(repoDir, ['rev-parse', '--is-shallow-repository']).out === 'true') return unavailable('The repository is a shallow clone: history is incomplete, so blame would wrongly point at the newest commit.', file, line, baseline);
  const base = git(repoDir, ['rev-parse', '--verify', '--quiet', `${baseline}^{commit}`]);
  if (!base.ok) return unavailable(`The baseline revision "${baseline}" does not exist in this repository.`, file, line, baseline);

  const blame = git(repoDir, ['blame', '-L', `${line},${line}`, '--porcelain', '--', file]);
  if (!blame.ok) return unavailable(`git blame could not read ${file}:${line}.`, file, line, baseline);
  const rows = blame.out.split('\n');
  const sha = /^([0-9a-f]{40})\b/.exec(rows[0] ?? '')?.[1];
  if (!sha) return unavailable('git blame output was not understood.', file, line, baseline);
  const currentLine = (rows.find((r) => r.startsWith('\t')) ?? '').slice(1).trim() || null;
  const subject = /^summary (.*)$/m.exec(blame.out)?.[1] ?? null;
  const authorTime = /^author-time (\d+)$/m.exec(blame.out)?.[1];
  const authorDate = authorTime ? new Date(Number(authorTime) * 1000).toISOString() : null;

  const uncommitted = /^0{40}$/.test(sha);
  const changedSinceBaseline = uncommitted || !git(repoDir, ['merge-base', '--is-ancestor', sha, baseline]).ok;
  const short = uncommitted ? null : sha.slice(0, 7);

  let previousLine: string | null = null;
  if (changedSinceBaseline) {
    // The same line number in the baseline version is only a hint: it is shown to the reviewer and never scored.
    const old = git(repoDir, ['show', `${baseline}:${file}`]);
    if (old.ok) previousLine = (old.out.split('\n')[line - 1] ?? '').trim() || null;
  }

  return {
    status: changedSinceBaseline ? 'RECENT_CHANGE' : 'NO_RECENT_CHANGE',
    detail: changedSinceBaseline
      ? uncommitted
        ? `Line ${line} of ${file} has uncommitted changes relative to the baseline ${baseline}.`
        : `Line ${line} of ${file} was last changed by commit ${short}, which is not part of the baseline ${baseline}.`
      : `Line ${line} of ${file} was last changed by commit ${short}, which is already part of the baseline ${baseline}.`,
    file,
    line,
    commit: short,
    subject: uncommitted ? null : subject,
    authorDate: uncommitted ? null : authorDate,
    previousLine,
    currentLine,
    baseline,
  };
}
