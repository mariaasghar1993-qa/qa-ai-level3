import { createHash } from 'node:crypto';

export interface Redactor {
  text(input: string): string;
  counts(): Record<string, number>;
}

const RULES: Array<{ name: string; pattern: RegExp; replacement: string }> = [
  { name: 'email', pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, replacement: '<email>' },
  { name: 'bearer-token', pattern: /\b(?:ghp|gho|ghs|github_pat)_[A-Za-z0-9_]{16,}\b/g, replacement: '<token>' },
  { name: 'api-key', pattern: /\bsk-[A-Za-z0-9_-]{16,}\b/g, replacement: '<token>' },
  { name: 'csrf-token', pattern: /\b[A-Za-z0-9]{64}\b/g, replacement: '<csrf>' },
  { name: 'card-number', pattern: /\b\d{13,19}\b/g, replacement: '<card>' },
  { name: 'password-field', pattern: /("?(?:password|passwd|pwd|cvc|card_number|name_on_card)"?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,&;}]+)/gi, replacement: '$1<redacted>' },
  { name: 'cookie-header', pattern: /\b(cookie|set-cookie|authorization)\s*:\s*[^\n]+/gi, replacement: '$1: <redacted>' },
  { name: 'windows-user-path', pattern: /[A-Za-z]:\\Users\\[^\\\s"']+/g, replacement: '<user-home>' },
  { name: 'posix-user-path', pattern: /\/(?:home|Users)\/[^/\s"']+/g, replacement: '<user-home>' },
];

/** Removes personal and secret-like values. Every rule hit is counted so the audit log can show what was redacted. */
export function createRedactor(): Redactor {
  const hits: Record<string, number> = {};
  return {
    text(input: string): string {
      let out = input;
      for (const rule of RULES) {
        out = out.replace(rule.pattern, (...args: unknown[]) => {
          hits[rule.name] = (hits[rule.name] ?? 0) + 1;
          // Rebuild the replacement so capture groups ($1) work.
          return rule.replacement.replace(/\$(\d)/g, (_m, i: string) => String(args[Number(i)] ?? ''));
        });
      }
      return out;
    },
    counts: () => ({ ...hits }),
  };
}

export const stripAnsi = (s: string): string => s.replace(/\x1b\[[0-9;]*m/g, '');

export const sha256 = (data: string | Buffer): string => createHash('sha256').update(data).digest('hex');

export const truncate = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max)}…[truncated ${s.length - max}]` : s);
