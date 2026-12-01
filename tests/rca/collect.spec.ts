import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { analyze } from '../../tools/rca/analyze';
import { collect } from '../../tools/rca/collect';
import { createRedactor } from '../../tools/rca/redact';
import { bundleSchema, rcaReportSchema } from '../../tools/rca/schema';
import { extractTraceFacts } from '../../tools/rca/trace';
import { readZipBuffer } from '../../tools/rca/zip';
import { buildZip } from './helpers';

const tmp = (): string => mkdtempSync(path.join(os.tmpdir(), 'rca-test-'));

test.describe('Redaction', () => {
  test('[RCA] personal and secret-like values are removed and counted', async () => {
    const r = createRedactor();
    const out = r.text('user qa.someone@example.com password=Hunter2! card 1234567890123456 at C:\\Users\\jane\\proj and ' + 'a'.repeat(64) + ' ghp_abcdefghijklmnopqrstuv');
    expect(out).not.toMatch(/qa\.someone|Hunter2|1234567890123456|jane|ghp_abc/);
    expect(out).toContain('<email>');
    expect(out).toContain('password=<redacted>');
    expect(r.counts()).toMatchObject({ email: 1, 'card-number': 1, 'windows-user-path': 1, 'bearer-token': 1 });
  });
});

test.describe('Zip reader', () => {
  for (const deflate of [false, true]) {
    test(`[RCA] reads ${deflate ? 'deflated' : 'stored'} entries`, async () => {
      const entries = readZipBuffer(buildZip({ 'a.txt': 'hello', 'dir/b.trace': '{"type":"x"}\n' }, deflate));
      expect([...entries.keys()]).toEqual(['a.txt', 'dir/b.trace']);
      expect(entries.get('dir/b.trace')?.().toString()).toBe('{"type":"x"}\n');
    });
  }
  test('[RCA] rejects data that is not a zip', async () => {
    expect(() => readZipBuffer(Buffer.from('not a zip at all'))).toThrow(/Not a zip/);
  });
});

test.describe('Trace facts', () => {
  const siteHost = 'automationexercise.com';
  const snapshot = (url: string, status: number, time: number, type = 'document', method = 'GET') => ({
    type: 'resource-snapshot',
    snapshot: { request: { url, method }, response: { status, content: {} }, _monotonicTime: time, _resourceType: type },
  });

  test('[RCA] keeps site errors, drops ad noise and assets, never keeps typed values, marks later requests as after the failure', async () => {
    const redactor = createRedactor();
    const facts = extractTraceFacts(
      {
        test: [
          { type: 'context-options', wallTime: 1000 },
          { type: 'before', callId: 'c1', class: 'Test', method: 'expect', title: 'Expect "toHaveURL"', startTime: 10, params: {} },
          { type: 'after', callId: 'c1', endTime: 100, error: { message: 'failed' } },
        ],
        pages: [
          { type: 'before', class: 'Frame', method: 'fill', startTime: 5, params: { selector: '#card', value: '1234567890123456' } },
          { type: 'before', class: 'Frame', method: 'click', startTime: 6, params: { selector: '#pay' } },
          { type: 'before', class: 'Page', method: '__waitInfo__', startTime: 7, params: {} },
          { type: 'console', messageType: 'error', text: 'Failed to load resource: the server responded with a status of 503 ()', location: { url: '' } },
          { type: 'console', messageType: 'error', text: 'Failed to load resource: net::ERR_FAILED', location: { url: 'https://pagead2.googlesyndication.com/x.js' } },
          { type: 'console', messageType: 'error', text: "Mixed Content: The page was loaded over HTTPS, but requested an insecure stylesheet 'http://fonts.googleapis.com/css'", location: { url: '' } },
        ],
        network: [
          snapshot('https://automationexercise.com/payment', 503, 90, 'document', 'POST'),
          snapshot('https://automationexercise.com/static/css/a.css', 200, 91, 'stylesheet'),
          snapshot('https://pagead2.googlesyndication.com/ad.js', -1, 92, 'script'),
          snapshot('https://fonts.googleapis.com/css?family=x', -1, 93, 'stylesheet'),
          snapshot('https://automationexercise.com/view_cart', 200, 150, 'document'),
        ],
        resource: () => undefined,
      },
      siteHost,
      redactor,
    );
    expect(facts.failingCall).toContain('Test.expect');
    expect(facts.wallTime).toBe(1000);
    expect(facts.lastActions.map((a) => a.call)).toEqual(['Frame.fill', 'Frame.click']);
    expect(JSON.stringify(facts)).not.toContain('1234567890123456');
    expect(facts.network.map((n) => `${n.method} ${n.target} ${n.status} ${n.beforeFailure}`)).toEqual(['POST /payment 503 true', 'GET /view_cart 200 false']);
    expect(facts.consoleErrors).toHaveLength(1);
    expect(facts.consoleErrors[0]?.text).toContain('503');
  });
});

test.describe('Collector and analyzer stages', () => {
  test('[RCA] with no Playwright report the stages still produce structured output and do not throw (graceful fallback)', async () => {
    const dir = tmp();
    const bundle = collect({ reportPath: path.join(dir, 'missing.json'), resultsDir: dir, cleanupLogPath: path.join(dir, 'none.jsonl'), outDir: path.join(dir, 'out'), siteHost: 'automationexercise.com' });
    expect(bundle.status).toBe('NO_REPORT');
    expect(bundle.warnings.join(' ')).toContain('not found');
    const report = analyze(path.join(dir, 'out'));
    expect(report.bundleStatus).toBe('NO_REPORT');
    expect(report.records).toEqual([]);
    expect(readFileSync(path.join(dir, 'out', 'rca.md'), 'utf8')).toContain('No Playwright JSON report was found');
  });

  test('[RCA] analyze with no bundle at all still writes a valid report', async () => {
    const dir = tmp();
    const report = analyze(dir);
    expect(rcaReportSchema.parse(JSON.parse(readFileSync(path.join(dir, 'rca.json'), 'utf8'))).bundleStatus).toBe(report.bundleStatus);
  });

  test('[RCA] a corrupt report is reported as NO_REPORT, not an exception', async () => {
    const dir = tmp();
    writeFileSync(path.join(dir, 'r.json'), '{not json');
    const bundle = collect({ reportPath: path.join(dir, 'r.json'), resultsDir: dir, cleanupLogPath: path.join(dir, 'c.jsonl'), outDir: path.join(dir, 'out'), siteHost: 'x' });
    expect(bundle.status).toBe('NO_REPORT');
  });

  test('[RCA] a green run gives NO_FAILURES and an audit entry; a failing run is collected with redacted text', async () => {
    const dir = tmp();
    const green = { stats: { startTime: '2026-01-01T00:00:00Z', expected: 1, unexpected: 0, flaky: 0, skipped: 0 }, config: { metadata: { actualWorkers: 1 } }, suites: [{ file: 'a.spec.ts', specs: [{ title: '[AE-01][P0] ok', line: 1, tests: [{ status: 'expected', projectName: 'ui', results: [] }] }], suites: [] }] };
    writeFileSync(path.join(dir, 'green.json'), JSON.stringify(green));
    const out = path.join(dir, 'out');
    expect(collect({ reportPath: path.join(dir, 'green.json'), resultsDir: dir, cleanupLogPath: path.join(dir, 'c.jsonl'), outDir: out, siteHost: 'x' }).status).toBe('NO_FAILURES');

    const failing = {
      stats: { startTime: '2026-01-01T00:00:00Z', expected: 0, unexpected: 1, flaky: 0, skipped: 0 },
      config: { metadata: { actualWorkers: 1 } },
      suites: [
        {
          file: 'tests/ui/cart.spec.ts',
          specs: [
            {
              title: '[AE-11][P0] boom',
              line: 7,
              tests: [{ status: 'unexpected', projectName: 'ui', annotations: [], results: [{ status: 'failed', duration: 10, startTime: '2026-01-01T00:00:00Z', errors: [{ message: 'Error: failed for qa.leak@example.com password=Secret123' }], attachments: [], steps: [] }] }],
            },
          ],
          suites: [],
        },
      ],
    };
    writeFileSync(path.join(dir, 'fail.json'), JSON.stringify(failing));
    const bundle = collect({ reportPath: path.join(dir, 'fail.json'), resultsDir: dir, cleanupLogPath: path.join(dir, 'c.jsonl'), outDir: out, siteHost: 'x' });
    expect(bundle.status).toBe('OK');
    expect(bundle.failures[0]?.scenarioId).toBe('AE-11');
    const text = readFileSync(path.join(out, 'bundle.json'), 'utf8');
    expect(text).not.toMatch(/qa\.leak|Secret123/);
    expect(bundle.warnings.join(' ')).toContain('No trace available');
    expect(bundleSchema.parse(JSON.parse(text)).redactions.email).toBeGreaterThan(0);

    const report = analyze(out);
    expect(report.records[0]?.classification).toBe('UNKNOWN');
    const audit = readFileSync(path.join(out, 'audit.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { stage: string; inputs: Array<{ sha256: string }> });
    expect(audit.map((a) => a.stage)).toEqual(['collect', 'collect', 'analyze']);
    expect(audit[2]?.inputs[0]?.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  test('[RCA] an attachment that cannot be found never leaks the user-home path into the bundle', async () => {
    const dir = tmp();
    const missing = 'C:\\Users\\jane.doe\\Documents\\proj\\test-results\\gone\\trace.zip';
    const report = {
      stats: { startTime: '2026-01-01T00:00:00Z', expected: 0, unexpected: 1, flaky: 0, skipped: 0 },
      config: { metadata: {} },
      suites: [{ file: 'a.spec.ts', specs: [{ title: '[AE-13][P0] gone', line: 1, tests: [{ status: 'unexpected', projectName: 'ui', annotations: [], results: [{ status: 'failed', duration: 1, startTime: '2026-01-01T00:00:00Z', errors: [{ message: 'boom', location: { file: 'C:\\Users\\jane.doe\\Documents\\proj\\tests\\ui\\x.spec.ts', line: 3 } }], attachments: [{ name: 'trace', path: missing }], steps: [] }] }] }], suites: [] }],
    };
    writeFileSync(path.join(dir, 'r.json'), JSON.stringify(report));
    collect({ reportPath: path.join(dir, 'r.json'), resultsDir: path.join(dir, 'none'), cleanupLogPath: path.join(dir, 'c.jsonl'), outDir: path.join(dir, 'out'), siteHost: 'x' });
    const text = readFileSync(path.join(dir, 'out', 'bundle.json'), 'utf8');
    expect(text).not.toContain('jane.doe');
    expect(text).toContain('<user-home>');
  });

  test('[RCA] a trace that belongs to a different execution is rejected as evidence', async () => {
    const dir = tmp();
    const resultsDir = path.join(dir, 'test-results', 'one');
    mkdirSync(resultsDir, { recursive: true });
    const trace = [JSON.stringify({ type: 'context-options', wallTime: Date.parse('2026-01-05T00:00:00Z') }), JSON.stringify({ type: 'before', callId: 'a', class: 'Test', method: 'expect', startTime: 1 }), JSON.stringify({ type: 'after', callId: 'a', endTime: 2, error: { message: 'x' } })].join('\n');
    writeFileSync(path.join(resultsDir, 'trace.zip'), buildZip({ 'test.trace': trace }, true));
    const report = {
      stats: { startTime: '2026-01-01T00:00:00Z', expected: 0, unexpected: 1, flaky: 0, skipped: 0 },
      config: { metadata: {} },
      suites: [{ file: 'a.spec.ts', specs: [{ title: '[AE-12][P0] stale', line: 1, tests: [{ status: 'unexpected', projectName: 'ui', annotations: [], results: [{ status: 'failed', duration: 1, startTime: '2026-01-01T00:00:00Z', errors: [{ message: 'boom' }], attachments: [{ name: 'trace', path: path.join('x', 'test-results', 'one', 'trace.zip') }], steps: [] }] }] }], suites: [] }],
    };
    writeFileSync(path.join(dir, 'r.json'), JSON.stringify(report));
    const bundle = collect({ reportPath: path.join(dir, 'r.json'), resultsDir: path.join(dir, 'test-results'), cleanupLogPath: path.join(dir, 'c.jsonl'), outDir: path.join(dir, 'out'), siteHost: 'x' });
    expect(bundle.warnings.join(' ')).toContain('different execution');
    expect(bundle.failures[0]?.artifacts.find((a) => a.kind === 'trace')?.present).toBe(false);
    expect(existsSync(path.join(dir, 'out', 'bundle.json'))).toBe(true);
  });
});
