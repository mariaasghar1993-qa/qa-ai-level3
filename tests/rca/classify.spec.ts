import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { classify, RUBRIC } from '../../tools/rca/classify';
import { bundleSchema, rcaRecordSchema, RCA_CATEGORIES } from '../../tools/rca/schema';
import { makeFailure, siteEvent } from './helpers';

const run = { runUrl: null, commitSha: 'abcdef1234567' };

test.describe('RCA classifier', () => {
  test('[RCA] a site 5xx on the failing request is ENVIRONMENT_OR_NETWORK, capped without a re-run, pending review', async () => {
    const record = classify(makeFailure({ network: [siteEvent(503)] }), run);
    expect(record.classification).toBe('ENVIRONMENT_OR_NETWORK');
    expect(record.confidence).toBe(RUBRIC.capWithoutRerun.ENVIRONMENT_OR_NETWORK);
    expect(record.status).toBe('HYPOTHESIS_PENDING_REVIEW');
    expect(record.confidence_notes.join(' ')).toContain('single observation');
    expect(record.evidence.some((e) => e.type === 'network' && e.summary.includes('HTTP 503'))).toBe(true);
    expect(record.alternatives.map((a) => a.classification)).not.toContain('ENVIRONMENT_OR_NETWORK');
  });

  test('[RCA] a 5xx that the test later recovered from is not blamed for a different failure', async () => {
    const f = makeFailure({ network: [siteEvent(503, '/view_cart', 'GET'), siteEvent(200, '/view_cart', 'GET')] });
    const record = classify(f, run);
    expect(record.classification).not.toBe('ENVIRONMENT_OR_NETWORK');
  });

  test('[RCA] two agreeing isolated re-runs raise confidence to the global cap and no higher', async () => {
    const record = classify(makeFailure({ network: [siteEvent(503)], rerun: { attempts: 2, passed: 2 } }), run);
    expect(record.confidence).toBe(RUBRIC.globalCap);
    expect(record.verification).toBe('RERUN_SUPPORTS');
    expect(record.evidence.some((e) => e.type === 'rerun')).toBe(true);
  });

  test('[RCA] one passing isolated re-run supports the hypothesis but does not earn the 0.90 ceiling (decision H-20)', async () => {
    const record = classify(makeFailure({ network: [siteEvent(503)], rerun: { attempts: 1, passed: 1 } }), run);
    expect(record.confidence).toBe(RUBRIC.capWithoutRerun.ENVIRONMENT_OR_NETWORK);
    expect(record.confidence).toBeLessThan(RUBRIC.globalCap);
    expect(record.verification).toBe('RERUN_SUPPORTS');
    expect(record.confidence_notes.join(' ')).toContain('2 agreeing runs are required');
  });

  test('[RCA] a re-run that passed once and failed once (1/2) is intermittent evidence and earns no bonus', async () => {
    const record = classify(makeFailure({ network: [siteEvent(503)], rerun: { attempts: 2, passed: 1 } }), run);
    expect(record.confidence).toBeLessThan(RUBRIC.globalCap);
  });

  test('[RCA] a test that passed on retry is told to watch the flake rate, not to re-run something the policy says is already retried', async () => {
    const record = classify(makeFailure({ outcome: 'flaky', attempts: 2, network: [siteEvent(503, '/view_cart', 'GET')] }), run);
    expect(record.recommended_action).toContain('passed on a Playwright retry');
    expect(record.recommended_action).not.toContain('Re-run the failing test in isolation');
  });

  test('[RCA] a missing trace lowers confidence and the reason is recorded', async () => {
    const f = makeFailure({
      error: { message: 'SchemaMismatchError: Response from /searchProduct (HTTP 520) did not match the expected schema: body is not valid JSON', location: null },
      artifacts: [{ kind: 'trace', path: 'gone/trace.zip', present: false }],
    });
    const record = classify(f, run);
    expect(record.confidence).toBeCloseTo(0.7, 2);
    expect(record.status).toBe('LOW_CONFIDENCE_PENDING_REVIEW');
    expect(record.confidence_notes.join(' ')).toContain('No usable trace');
  });

  test('[RCA] a site error page in the snapshot is evidence even without a recorded 5xx', async () => {
    const record = classify(makeFailure({ domExcerpt: '- heading "This website is under heavy load (queue full)" [level=2]' }), run);
    expect(record.classification).toBe('ENVIRONMENT_OR_NETWORK');
    expect(record.evidence.map((e) => e.summary).join(' ')).toContain('error page');
  });

  test('[RCA] a strict-mode violation points to LOCATOR_OR_UI_CHANGE', async () => {
    const f = makeFailure({ error: { message: "Error: strict mode violation: getByRole('link') resolved to 2 elements", location: null } });
    const record = classify(f, run);
    expect(record.classification).toBe('LOCATOR_OR_UI_CHANGE');
    expect(record.owner).toContain('page object');
  });

  test('[RCA] a JavaScript runtime error in test code points to TEST_SCRIPT_DEFECT', async () => {
    const f = makeFailure({ error: { message: "TypeError: Cannot read properties of undefined (reading 'id')", location: 'src/pages/CartPages.ts:12' } });
    expect(classify(f, run).classification).toBe('TEST_SCRIPT_DEFECT');
  });

  test('[RCA] a test that passed on retry is TIMING_OR_FLAKINESS', async () => {
    const record = classify(makeFailure({ outcome: 'flaky', attempts: 2, artifacts: [] }), run);
    expect(record.classification).toBe('TIMING_OR_FLAKINESS');
  });

  test('[RCA] a failed account cleanup points to TEST_DATA_OR_STATE', async () => {
    const record = classify(makeFailure({ cleanup: [{ status: 'FAILED', detail: 'HTTP 503' }], error: { message: 'Error: Cleanup failed for 1 account(s)', location: null } }), run);
    expect(record.classification).toBe('TEST_DATA_OR_STATE');
  });

  test('[RCA] a value mismatch with healthy responses stays low-confidence: classified UNKNOWN, PRODUCT_DEFECT kept as an unverified alternative', async () => {
    const record = classify(makeFailure({ network: [siteEvent(200, '/view_cart', 'GET')] }), run);
    expect(record.classification).toBe('UNKNOWN');
    expect(record.confidence).toBeLessThan(RUBRIC.unknownBelow);
    expect(record.alternatives.map((a) => a.classification)).toContain('PRODUCT_DEFECT');
    expect(record.likely_root_cause).toContain('Unverified');
  });

  test('[RCA] an injected fault can never be reported as a PRODUCT_DEFECT', async () => {
    const f = makeFailure({ network: [siteEvent(200, '/view_cart', 'GET')], annotations: [{ type: 'fault-injection', description: 'FI-01 script fault' }] });
    const record = classify(f, run);
    expect(record.classification).not.toBe('PRODUCT_DEFECT');
    expect(record.alternatives.find((a) => a.classification === 'PRODUCT_DEFECT')?.score ?? 0).toBe(0);
  });

  test('[RCA] with no evidence at all the result is UNKNOWN, never a guess', async () => {
    const record = classify(makeFailure({ error: { message: 'Error: something unexpected', location: null }, artifacts: [] }), run);
    expect(record.classification).toBe('UNKNOWN');
    expect(record.confidence_notes.join(' ')).toContain('No rule matched');
  });

  test('[RCA] every record is schema-valid, uses an allowed category and requires human approval', async () => {
    const cases = [
      makeFailure({ network: [siteEvent(503)] }),
      makeFailure({ outcome: 'flaky', attempts: 2 }),
      makeFailure({ error: { message: 'TypeError: x is not a function', location: null } }),
      makeFailure({ artifacts: [] }),
    ];
    for (const f of cases) {
      const record = rcaRecordSchema.parse(classify(f, run));
      expect(RCA_CATEGORIES).toContain(record.classification);
      expect(record.requires_human_approval).toBe(true);
      expect(record.confidence).toBeLessThanOrEqual(RUBRIC.globalCap);
      expect(record.provenance.model).toBeNull();
      expect(record.reproduction).toContain('npx playwright test');
    }
  });

  test('[RCA] it is reproducible: same input gives the same record apart from nothing time-based', async () => {
    const f = makeFailure({ network: [siteEvent(503)] });
    expect(classify(f, run)).toEqual(classify(f, run));
  });
});

test.describe('RCA classifier on real evidence (regression, not an accuracy claim)', () => {
  // Bundles collected from real Playwright runs on 2026-11-24 and 2026-11-30 (see docs/assumptions-log.md V-55).
  // The expected classifications are the rules' output, reviewed by a human; they guard against rule regressions.
  for (const file of ['real-2026-11-24.bundle.json', 'real-2026-11-30.bundle.json']) {
    test(`[RCA] ${file}: every real failure carries a site 5xx and is ENVIRONMENT_OR_NETWORK, pending review`, async () => {
      const bundle = bundleSchema.parse(JSON.parse(readFileSync(path.join(__dirname, 'fixtures', file), 'utf8')));
      expect(bundle.failures.length).toBeGreaterThan(0);
      for (const f of bundle.failures) {
        const record = classify(f, { runUrl: bundle.run.runUrl, commitSha: bundle.run.commitSha });
        expect(record.classification, `${f.scenarioId}`).toBe('ENVIRONMENT_OR_NETWORK');
        expect(record.status).toBe('HYPOTHESIS_PENDING_REVIEW');
        expect(record.requires_human_approval).toBe(true);
      }
    });
  }
});
