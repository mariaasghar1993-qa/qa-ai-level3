import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { classify } from '../../tools/rca/classify';
import { codeChangeEvidence } from '../../tools/rca/git';
import { rerunEligibility } from '../../tools/rca/policy';
import { createRedactor } from '../../tools/rca/redact';
import type { CodeChange } from '../../tools/rca/schema';
import { extractTraceFacts } from '../../tools/rca/trace';
import { makeFailure, siteEvent } from './helpers';

const run = { runUrl: null, commitSha: 'abcdef1234567' };
// A real Playwright failure text: the call log of every failed expect contains "waiting for locator", which must not be read as "element not found".
const MISMATCH = 'Error: expect(locator).toHaveText(expected) failed\n\nLocator:  locator(\'#product-1\')\nExpected: "Rs. 2000"\nReceived: "Rs. 1500"\nTimeout:  10000ms\n\nCall log:\n  - Expect "toHaveText" with timeout 10000ms\n  - waiting for locator(\'#product-1\')\n    14 × locator resolved to <td class="cart_total">…</td>';

const recent: CodeChange = {
  status: 'RECENT_CHANGE',
  detail: 'Line 20 of tests/fault-injection/x.spec.ts was last changed by commit abc1234, which is not part of the baseline main.',
  file: 'tests/fault-injection/x.spec.ts',
  line: 20,
  commit: 'abc1234',
  subject: 'test: update expected total',
  authorDate: '2026-12-01T10:00:00.000Z',
  previousLine: 'await expect(total).toHaveText(`Rs. ${unit * qty}`);',
  currentLine: 'await expect(total).toHaveText(`Rs. ${unit * (qty + 1)}`);',
  baseline: 'main',
};

test.describe('Code-change evidence (FI-01 support)', () => {
  const sh = (cwd: string, ...args: string[]): string => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' }).trim();

  test('[RCA] a wrong value on a line changed after the baseline is TEST_SCRIPT_DEFECT; PRODUCT_DEFECT stays an alternative, less likely', async () => {
    const record = classify(makeFailure({ error: { message: MISMATCH, location: 'tests/fault-injection/x.spec.ts:20' }, codeChange: recent }), run);
    expect(record.classification).toBe('TEST_SCRIPT_DEFECT');
    expect(record.evidence.some((e) => e.type === 'code-change' && e.summary.includes('abc1234'))).toBe(true);
    const product = record.alternatives.find((a) => a.classification === 'PRODUCT_DEFECT');
    expect(product?.assessment).toBe('LESS_LIKELY');
    expect(record.alternatives.find((a) => a.classification === 'LOCATOR_OR_UI_CHANGE')?.assessment).not.toBe('PLAUSIBLE_UNRESOLVED');
    expect(record.likely_root_cause).toContain('commit abc1234');
    expect(record.unresolved_uncertainty.join(' ')).toContain('does not prove which version');
    expect(record.confidence).toBeLessThanOrEqual(0.8);
  });

  test('[RCA] the same wrong value WITHOUT code-change evidence is not called a script defect', async () => {
    const record = classify(makeFailure({ error: { message: MISMATCH, location: 'tests/ui/cart.spec.ts:20' } }), run);
    expect(record.classification).not.toBe('TEST_SCRIPT_DEFECT');
    const unavailable: CodeChange = { ...recent, status: 'UNAVAILABLE', detail: 'No baseline revision was given.' };
    const noBaseline = classify(makeFailure({ error: { message: MISMATCH, location: 'tests/ui/cart.spec.ts:20' }, codeChange: unavailable }), run);
    expect(noBaseline.classification).not.toBe('TEST_SCRIPT_DEFECT');
    expect(noBaseline.unresolved_uncertainty.join(' ')).toContain('No code-change evidence');
  });

  test('[RCA] a recent code change never overrides a recorded site error', async () => {
    const record = classify(makeFailure({ error: { message: MISMATCH, location: null }, codeChange: recent, network: [siteEvent(503)] }), run);
    expect(record.classification).toBe('ENVIRONMENT_OR_NETWORK');
  });

  test('[RCA] git evidence: changed line, unchanged line, uncommitted line, missing baseline and unsafe revision', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'rca-git-'));
    sh(dir, 'init', '-q', '-b', 'main');
    const file = 'a.spec.ts';
    writeFileSync(path.join(dir, file), 'line one\nexpect(total).toBe(300)\nline three\n');
    sh(dir, 'add', '.');
    sh(dir, 'commit', '-q', '-m', 'baseline');
    const baseline = sh(dir, 'rev-parse', 'HEAD');
    writeFileSync(path.join(dir, file), 'line one\nexpect(total).toBe(400)\nline three\n');
    sh(dir, 'commit', '-q', '-am', 'fault: change expectation');

    const changed = codeChangeEvidence({ repoDir: dir, file, line: 2, baseline });
    expect(changed.status).toBe('RECENT_CHANGE');
    expect(changed.subject).toBe('fault: change expectation');
    expect(changed.previousLine).toBe('expect(total).toBe(300)');
    expect(changed.currentLine).toBe('expect(total).toBe(400)');
    expect(changed.commit).toMatch(/^[0-9a-f]{7}$/);

    expect(codeChangeEvidence({ repoDir: dir, file, line: 1, baseline }).status).toBe('NO_RECENT_CHANGE');

    writeFileSync(path.join(dir, file), 'line one\nexpect(total).toBe(400)\nline three edited\n');
    const dirty = codeChangeEvidence({ repoDir: dir, file, line: 3, baseline });
    expect(dirty.status).toBe('RECENT_CHANGE');
    expect(dirty.commit).toBeNull();
    expect(dirty.detail).toContain('uncommitted');

    expect(codeChangeEvidence({ repoDir: dir, file, line: 2, baseline: null }).status).toBe('UNAVAILABLE');
    expect(codeChangeEvidence({ repoDir: dir, file, line: 2, baseline: '--output=evil' }).status).toBe('UNAVAILABLE');
    expect(codeChangeEvidence({ repoDir: dir, file: '../secret', line: 2, baseline }).status).toBe('UNAVAILABLE');
    expect(codeChangeEvidence({ repoDir: dir, file, line: 2, baseline: 'no-such-rev' }).status).toBe('UNAVAILABLE');
  });
});

test.describe('Test-controlled network fault (FI-02 support)', () => {
  const injected = siteEvent(503, '/add_to_cart/1', 'POST', { injectedMarker: 'FI-02' });
  const note = { type: 'fault-injection', description: 'FI-02 network: add_to_cart answered with HTTP 503 by page.route (local test context only)' };

  test('[RCA] annotation plus marker header on the response: ENVIRONMENT_OR_NETWORK, labelled test-controlled, product defect ruled out, no false outage claims', async () => {
    const record = classify(makeFailure({ scenarioId: 'FI-02', project: 'fi', file: 'tests/fault-injection/fi02-network.spec.ts', annotations: [note], network: [injected] }), run);
    expect(record.classification).toBe('ENVIRONMENT_OR_NETWORK');
    expect(record.likely_root_cause).toContain('Test-controlled');
    expect(record.likely_root_cause).toContain('not a product defect and not a real site outage');
    expect(record.alternatives.find((a) => a.classification === 'PRODUCT_DEFECT')?.assessment).toBe('RULED_OUT');
    expect(record.recommended_action).toContain('neither a product defect nor a site outage');
    const text = JSON.stringify(record);
    expect(text).not.toContain('No independent site-health data');
    expect(text).not.toContain('Whether the 5xx is a site-side defect');
    expect(record.evidence.some((e) => e.type === 'annotation')).toBe(true);
  });

  test('[RCA] an annotation without the marker on the response is not treated as test-controlled', async () => {
    const record = classify(makeFailure({ annotations: [note], network: [siteEvent(503, '/add_to_cart/1', 'POST')] }), run);
    expect(record.likely_root_cause).not.toContain('Test-controlled');
  });

  test('[RCA] a declared network fault injection is never re-run automatically', async () => {
    const e = rerunEligibility(makeFailure({ project: 'fi', file: 'tests/fault-injection/fi02-network.spec.ts', annotations: [note] }));
    expect(e.eligible).toBe(false);
    expect(e.code).toBe('INJECTED_FAULT');
  });

  test('[RCA] the trace parser keeps only the marker header value of a response, nothing else from the headers', async () => {
    const facts = extractTraceFacts(
      {
        test: [{ type: 'context-options', wallTime: 1000 }],
        pages: [],
        network: [
          {
            type: 'resource-snapshot',
            snapshot: {
              request: { url: 'https://automationexercise.com/add_to_cart/1', method: 'GET' },
              response: { status: 503, content: {}, headers: [{ name: 'X-Fault-Injection', value: 'FI-02' }, { name: 'set-cookie', value: 'session=SECRET' }] },
              _monotonicTime: 5,
              _resourceType: 'xhr',
            },
          },
        ],
        resource: () => undefined,
      },
      'automationexercise.com',
      createRedactor(),
    );
    expect(facts.network[0]?.injectedMarker).toBe('FI-02');
    expect(JSON.stringify(facts)).not.toContain('SECRET');
  });
});
