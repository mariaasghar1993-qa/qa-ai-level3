import { appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { auditEntrySchema, type AuditEntry } from './schema';

/** Append-only audit log: one JSON object per line, never rewritten. */
export function appendAudit(outDir: string, entry: Omit<AuditEntry, 'ts' | 'inputs' | 'details'> & Partial<Pick<AuditEntry, 'inputs' | 'details'>>): void {
  mkdirSync(outDir, { recursive: true });
  const parsed = auditEntrySchema.parse({ ts: new Date().toISOString(), ...entry });
  appendFileSync(path.join(outDir, 'audit.jsonl'), `${JSON.stringify(parsed)}\n`);
}
