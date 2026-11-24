import { appendFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

export type CleanupStatus = 'DELETED' | 'ALREADY_ABSENT' | 'FAILED';

const logFile = path.join('reports', 'cleanup-log.jsonl');

/**
 * Appends one cleanup record. The email is stored as a short hash, except for FAILED cleanups:
 * the synthetic address is kept there so the residual account can be removed manually.
 */
export function logCleanup(entry: { test: string; email: string; status: CleanupStatus; detail?: string }): void {
  mkdirSync(path.dirname(logFile), { recursive: true });
  const record = {
    ts: new Date().toISOString(),
    test: entry.test,
    accountRef: createHash('sha256').update(entry.email).digest('hex').slice(0, 10),
    status: entry.status,
    detail: entry.detail,
    residualEmail: entry.status === 'FAILED' ? entry.email : undefined,
  };
  appendFileSync(logFile, `${JSON.stringify(record)}\n`);
}
