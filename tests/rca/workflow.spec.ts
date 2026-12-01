import { expect, test } from '@playwright/test';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { analyze } from '../../tools/rca/analyze';
import { classify } from '../../tools/rca/classify';
import { DEFAULT_POLICY, loadPolicy, rerunEligibility } from '../../tools/rca/policy';
import { assertProposalPath, renderProposal, writeProposals } from '../../tools/rca/proposals';
import { recordReview } from '../../tools/rca/review';
import { playwrightExecute, rerun } from '../../tools/rca/rerun';
import { bundleSchema, rcaReportSchema, RCA_CATEGORIES, type Failure } from '../../tools/rca/schema';
import { makeFailure, siteEvent } from './helpers';

const run = { runUrl: null, commitSha: 'abcdef1234567' };
const tmp = (): string => mkdtempSync(path.join(os.tmpdir(), 'rca-wf-'));

function writeBundle(dir: string, failures: Failure[]): void {
  mkdirSync(dir, { recursive: true });
  const bundle = bundleSchema.parse({
    schemaVersion: 1,
    generatedAt: '2026-01-01T00:00:00Z',
    run: { runUrl: null, commitSha: 'abcdef1234567', branch: 'x', startedAt: null, workers: 1, totals: { expected: 0, unexpected: failures.length, flaky: 0, skipped: 0 } },
    status: 'OK',
    warnings: [],
    redactions: {},
    failures,
  });
  writeFileSync(path.join(dir, 'bundle.json'), JSON.stringify(bundle));
}

test.describe('Alternatives, uncertainty and provisional wording', () => {
  test('[RCA] every record lists every other category with an assessment and a reason', async () => {
    const record = classify(makeFailure({ network: [siteEvent(503)] }), run);
    const expected = RCA_CATEGORIES.filter((c) => c !== 'UNKNOWN' && c !== record.classification);
    expect(record.alternatives.map((a) => a.classification).sort()).toEqual([...expected].sort());
    for (const a of record.alternatives) expect(a.reasoning.length, a.classification).toBeGreaterThan(10);
  });

  test('[RCA] a site 5xx keeps PRODUCT_DEFECT as an unresolved alternative by recorded decision, and lists what is unknown', async () => {
    const record = classify(makeFailure({ network: [siteEvent(503)] }), run);
    const product = record.alternatives.find((a) => a.classification === 'PRODUCT_DEFECT');
    expect(product?.assessment).toBe('PLAUSIBLE_UNRESOLVED');
    expect(product?.retainedBy).toBe('policy');
    expect(product?.reasoning).toContain('H-14');
    const text = record.unresolved_uncertainty.join(' ');
    expect(text).toContain('No isolated re-run');
    expect(text).toContain('traffic itself');
    expect(text).toContain('site-health');
    expect(text).toContain('response body');
  });

  test('[RCA] the classification is provisional and the score is labelled as not calibrated', async () => {
    const record = classify(makeFailure({ network: [siteEvent(503)] }), run);
    expect(record.likely_root_cause.startsWith('Provisional, not confirmed')).toBe(true);
    expect(record.verification).toBe('NOT_VERIFIED');
    expect(record.confidence_kind).toBe('heuristic-score-not-calibrated');
  });

  test('[RCA] a Cloudflare 52x keeps THIRD_PARTY_DEPENDENCY as a plausible alternative', async () => {
    const f = makeFailure({ error: { message: 'SchemaMismatchError: Response from /searchProduct (HTTP 520) did not match the expected schema: body is not valid JSON', location: null } });
    const record = classify(f, run);
    expect(record.alternatives.find((a) => a.classification === 'THIRD_PARTY_DEPENDENCY')?.assessment).toBe('PLAUSIBLE_UNRESOLVED');
  });

  test('[RCA] the generated Markdown tells the reader the score is not a probability and shows alternatives and uncertainty', async () => {
    const dir = tmp();
    writeBundle(dir, [makeFailure({ network: [siteEvent(503)] })]);
    analyze(dir);
    const md = readFileSync(path.join(dir, 'rca.md'), 'utf8');
    expect(md).toContain('not a calibrated probability');
    expect(md).toContain('Alternatives considered:');
    expect(md).toContain('Unresolved uncertainty:');
    expect(md).toContain('kept by recorded decision');
  });
});

test.describe('Re-run policy (decision H-14, option B)', () => {
  test('[RCA] flagship and invoice scenarios are not eligible; AE-16 (address check, never reaches payment) is, and the record notes the unknown order state', async () => {
    for (const scenarioId of ['AE-15', 'AE-17']) {
      const f = makeFailure({ scenarioId, network: [siteEvent(503)] });
      expect(rerunEligibility(f).eligible, scenarioId).toBe(false);
    }
    expect(rerunEligibility(makeFailure({ scenarioId: 'AE-16', network: [siteEvent(503, '/view_cart', 'GET')] })).eligible).toBe(true);
    const record = classify(makeFailure({ scenarioId: 'AE-15', network: [siteEvent(503)] }), run);
    expect(record.verification).toBe('RERUN_EXCLUDED_BY_POLICY');
    expect(record.rerun_policy.eligible).toBe(false);
    expect(record.unresolved_uncertainty.join(' ')).toContain('created an order');
    expect(record.confidence).toBeLessThanOrEqual(0.8);
  });

  test('[RCA] AE-16 stays excluded if its failure touched /payment', async () => {
    const e = rerunEligibility(makeFailure({ scenarioId: 'AE-16', network: [siteEvent(503, '/payment', 'POST')] }));
    expect(e.code).toBe('POLICY_EXCLUDED_URL');
  });

  test('[RCA] any failure that touched /payment is excluded even if its scenario id is not on the list', async () => {
    const f = makeFailure({ scenarioId: 'AE-99', network: [siteEvent(503, '/payment', 'POST')] });
    const e = rerunEligibility(f);
    expect(e.eligible).toBe(false);
    expect(e.code).toBe('POLICY_EXCLUDED_URL');
  });

  test('[RCA] advice for an excluded checkout scenario never tells the reader to re-run it, and the uncertainty is not duplicated', async () => {
    const record = classify(makeFailure({ scenarioId: 'AE-15', network: [siteEvent(503)], rerun: { attempts: 0, passed: 0, skippedReason: rerunEligibility(makeFailure({ scenarioId: 'AE-15' })).reason } }), run);
    expect(record.recommended_action).toContain('do not re-run it automatically');
    expect(record.recommended_action).not.toContain('Re-run the failing test in isolation');
    expect(record.validation).toContain('not available for this scenario by policy');
    const rerunLines = record.unresolved_uncertainty.filter((u) => /re-run/i.test(u) && /checkout\/payment/.test(u));
    expect(rerunLines).toHaveLength(1);
  });

  test('[RCA] evidence text contains no mis-encoded characters', async () => {
    const record = classify(makeFailure({ network: [siteEvent(503)] }), run);
    expect(JSON.stringify(record)).not.toMatch(/[âÃÂ]/);
  });

  test('[RCA] an ordinary test is eligible; a test that already passed on retry is not re-run again', async () => {
    expect(rerunEligibility(makeFailure()).eligible).toBe(true);
    expect(rerunEligibility(makeFailure({ outcome: 'flaky', attempts: 2 })).code).toBe('ALREADY_RETRIED');
  });

  test('[RCA] a file or project outside the allowlist is refused', async () => {
    expect(rerunEligibility(makeFailure({ file: 'src/pages/App.ts' })).code).toBe('NOT_ALLOWED');
    expect(rerunEligibility(makeFailure({ project: 'rca' })).code).toBe('NOT_ALLOWED');
  });

  test('[RCA] the policy file is valid and keeps checkout excluded; the built-in default is equally strict', async () => {
    expect(loadPolicy().rerun.excludedScenarios).toEqual(['AE-15', 'AE-17']);
    expect(DEFAULT_POLICY.rerun.excludedScenarios).toEqual(['AE-15', 'AE-17']);
    const dir = tmp();
    writeFileSync(path.join(dir, 'bad.json'), JSON.stringify({ rerun: { maxAttemptsPerTest: 99 } }));
    expect(() => loadPolicy(path.join(dir, 'bad.json'))).toThrow(/Invalid RCA policy/);
  });
});

test.describe('Isolated re-run orchestration', () => {
  const healthy = async () => ({ healthy: true, detail: 'ok' });

  test('[RCA] an eligible test is re-run until two attempts pass, then stops; excluded tests are never executed', async () => {
    const dir = tmp();
    const eligible = makeFailure({ id: 't-elig001' });
    const excluded = makeFailure({ id: 't-excl001', scenarioId: 'AE-15' });
    writeBundle(dir, [eligible, excluded]);
    const executed: string[] = [];
    const file = await rerun(dir, { health: healthy, execute: (f) => (executed.push(f.id), { ran: true, passed: true, detail: 'passed' }) });
    expect(executed).toEqual(['t-elig001', 't-elig001']);
    expect(file.results['t-elig001']).toEqual({ attempts: 2, passed: 2 });
    expect(file.results['t-excl001']?.attempts).toBe(0);
    expect(file.results['t-excl001']?.skippedReason).toContain('H-14');
  });

  test('[RCA] a test that keeps failing is tried at most twice and recorded as 0/2', async () => {
    const dir = tmp();
    writeBundle(dir, [makeFailure({ id: 't-fail001' })]);
    let calls = 0;
    const file = await rerun(dir, { health: healthy, execute: () => (calls++, { ran: true, passed: false, detail: 'failed again' }) });
    expect(calls).toBe(2);
    expect(file.results['t-fail001']).toEqual({ attempts: 2, passed: 0 });
  });

  test('[RCA] nothing is executed while the site is unhealthy, and the reason is recorded', async () => {
    const dir = tmp();
    writeBundle(dir, [makeFailure({ id: 't-sick001' })]);
    let calls = 0;
    const file = await rerun(dir, { health: async () => ({ healthy: false, detail: 'HTTP 503' }), execute: () => (calls++, { ran: true, passed: true, detail: '' }) });
    expect(calls).toBe(0);
    expect(file.results['t-sick001']?.skippedReason).toContain('HTTP 503');
  });

  test('[RCA] the total number of re-run executions is capped', async () => {
    const dir = tmp();
    writeBundle(dir, Array.from({ length: 7 }, (_, i) => makeFailure({ id: `t-bulk00${i}` })));
    let calls = 0;
    await rerun(dir, { health: healthy, execute: () => (calls++, { ran: true, passed: true, detail: '' }) });
    expect(calls).toBe(DEFAULT_POLICY.rerun.maxTotalReruns);
  });

  test('[RCA] each re-run attempt is written to the audit log', async () => {
    const dir = tmp();
    writeBundle(dir, [makeFailure({ id: 't-aud0001' }), makeFailure({ id: 't-aud0002', scenarioId: 'AE-15' })]);
    await rerun(dir, { health: healthy, execute: () => ({ ran: true, passed: true, detail: 'passed' }) });
    const audit = readFileSync(path.join(dir, 'audit.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { stage: string; action: string });
    expect(audit.filter((a) => a.stage === 'rerun')).toHaveLength(3);
    expect(audit.map((a) => a.action).join(' ')).toContain('POLICY_EXCLUDED_SCENARIO');
  });

  test('[RCA] the real executor refuses a file outside the allowlist before spawning anything', async () => {
    const out = playwrightExecute(DEFAULT_POLICY)(makeFailure({ file: 'src/pages/App.ts' }), 1, tmp());
    expect(out.ran).toBe(false);
    expect(out.detail).toContain('allowlist');
  });

  test('[RCA] merging re-run results changes the verification state and the score; a failing re-run lowers the environment explanation', async () => {
    const supports = classify(makeFailure({ network: [siteEvent(503)], rerun: { attempts: 2, passed: 2 } }), run);
    expect(supports.verification).toBe('RERUN_SUPPORTS');
    expect(supports.likely_root_cause.startsWith('Supported by an isolated re-run')).toBe(true);
    expect(supports.confidence).toBeGreaterThan(0.8);

    const contradicts = classify(makeFailure({ network: [siteEvent(503)], rerun: { attempts: 2, passed: 0 } }), run);
    expect(contradicts.verification).toBe('RERUN_CONTRADICTS');
    expect(contradicts.confidence).toBeLessThan(0.8);
    expect(contradicts.likely_root_cause).not.toMatch(/^Supported/);

    const skipped = classify(makeFailure({ network: [siteEvent(503)], rerun: { attempts: 0, passed: 0, skippedReason: 'site unhealthy' } }), run);
    expect(skipped.verification).toBe('RERUN_SKIPPED');
    expect(skipped.confidence).toBeLessThanOrEqual(0.8);
  });

  test('[RCA] analyze merges rerun.json from disk', async () => {
    const dir = tmp();
    const f = makeFailure({ id: 't-merge001', network: [siteEvent(503)] });
    writeBundle(dir, [f]);
    writeFileSync(path.join(dir, 'rerun.json'), JSON.stringify({ generatedAt: 'x', results: { 't-merge001': { attempts: 1, passed: 1 } } }));
    const report = analyze(dir);
    expect(report.records[0]?.verification).toBe('RERUN_SUPPORTS');
  });
});

test.describe('Human review', () => {
  function prepared(): { dir: string; id: string } {
    const dir = tmp();
    writeBundle(dir, [makeFailure({ network: [siteEvent(503)] })]);
    const report = analyze(dir);
    return { dir, id: report.records[0]?.rcaId as string };
  }

  test('[RCA] a named human decision is recorded, applied to the report and written to the audit log', async () => {
    const { dir, id } = prepared();
    recordReview(dir, { rcaId: id, decision: 'APPROVED', reviewer: 'Maria Asghar', note: 'Evidence reviewed in the trace; provisional only.' });
    const report = rcaReportSchema.parse(JSON.parse(readFileSync(path.join(dir, 'rca.json'), 'utf8')));
    expect(report.records[0]?.status).toBe('APPROVED');
    expect(report.records[0]?.requires_human_approval).toBe(true);
    expect(readFileSync(path.join(dir, 'rca.md'), 'utf8')).toContain('APPROVED by Maria Asghar');
    const audit = readFileSync(path.join(dir, 'audit.jsonl'), 'utf8');
    expect(audit).toContain('"stage":"review"');
    expect(readFileSync(path.join(dir, 'approvals.jsonl'), 'utf8')).toContain('Maria Asghar');
  });

  test('[RCA] a reviewer can override the classification and the change is visible in the notes', async () => {
    const { dir, id } = prepared();
    recordReview(dir, { rcaId: id, decision: 'CHANGES_REQUESTED', reviewer: 'Maria Asghar', note: 'Treat as unknown until re-run is possible.', overrideClassification: 'UNKNOWN' });
    const record = rcaReportSchema.parse(JSON.parse(readFileSync(path.join(dir, 'rca.json'), 'utf8'))).records[0];
    expect(record?.classification).toBe('UNKNOWN');
    expect(record?.confidence_notes.join(' ')).toContain('Reviewer changed the classification');
  });

  test('[RCA] decisions from automated-looking names, unknown ids and empty notes are refused, and nothing is written', async () => {
    const { dir, id } = prepared();
    for (const reviewer of ['Copilot', 'claude', 'rca-agent', 'deterministic-rules', 'bot']) {
      expect(() => recordReview(dir, { rcaId: id, decision: 'APPROVED', reviewer, note: 'looks fine to me thanks' }), reviewer).toThrow(/automated actor/);
    }
    expect(() => recordReview(dir, { rcaId: 'rca-nope', decision: 'APPROVED', reviewer: 'Maria', note: 'long enough note here' })).toThrow(/Unknown rcaId/);
    expect(() => recordReview(dir, { rcaId: id, decision: 'APPROVED', reviewer: 'Maria', note: 'ok' })).toThrow(/note/);
    expect(existsSync(path.join(dir, 'approvals.jsonl'))).toBe(false);
  });

  test('[RCA] the rules never approve anything on their own', async () => {
    const { dir } = prepared();
    const report = rcaReportSchema.parse(JSON.parse(readFileSync(path.join(dir, 'rca.json'), 'utf8')));
    expect(report.records.every((r) => r.status === 'HYPOTHESIS_PENDING_REVIEW' || r.status === 'LOW_CONFIDENCE_PENDING_REVIEW')).toBe(true);
    expect(existsSync(path.join(dir, 'approvals.jsonl'))).toBe(false);
  });
});

test.describe('Repair proposals (proposals only)', () => {
  test('[RCA] briefs are written only under <out>/proposals and say they are not applied', async () => {
    const dir = tmp();
    writeBundle(dir, [makeFailure({ network: [siteEvent(503)] })]);
    analyze(dir);
    const files = writeProposals(dir);
    expect(files).toHaveLength(1);
    const text = readFileSync(path.resolve(files[0] as string), 'utf8');
    expect(path.resolve(files[0] as string).startsWith(path.resolve(dir, 'proposals'))).toBe(true);
    expect(text).toContain('PROPOSAL ONLY. NOT APPLIED');
    expect(text).toContain('DRAFT: the classification has not been approved');
    expect(text).toContain('No code change proposed');
    expect(text).toContain('Do not remove, loosen or skip an assertion');
  });

  test('[RCA] the write guard refuses paths outside the proposals folder and inside protected repository folders', async () => {
    const dir = tmp();
    expect(() => assertProposalPath(dir, path.join(dir, 'proposals', '..', 'x.md'))).toThrow(/outside/);
    expect(() => assertProposalPath(dir, 'src/pages/App.ts')).toThrow(/outside/);
    expect(() => assertProposalPath(dir, path.join(dir, 'rca.json'))).toThrow(/outside/);
    expect(() => assertProposalPath(path.join('tests', 'rca-out'), path.join('tests', 'rca-out', 'proposals', 'x.md'))).toThrow(/protected/);
    expect(assertProposalPath(dir, path.join(dir, 'proposals', 'ok.md'))).toContain('ok.md');
  });

  test('[RCA] a locator proposal asks for a code change, keeps assertions strict, and still carries no diff', async () => {
    const record = classify(makeFailure({ error: { message: "Error: strict mode violation: getByRole('link') resolved to 2 elements", location: null } }), run);
    const text = renderProposal(record, undefined);
    expect(text).toContain('code change (to be drafted and reviewed)');
    expect(text).toContain('does **not** generate a diff');
    expect(text).not.toMatch(/^[-+]{3} /m);
  });

  test('[RCA] a product-defect candidate never proposes changing the test', async () => {
    const record = classify(makeFailure({ network: [siteEvent(200, '/view_cart', 'GET')], rerun: { attempts: 2, passed: 0 } }), run);
    const text = renderProposal({ ...record, classification: 'PRODUCT_DEFECT' }, undefined);
    expect(text).toContain('No test change');
    expect(text).toContain('no code change');
  });

  test('[RCA] an approved record changes the approval line of its proposal', async () => {
    const record = classify(makeFailure({ network: [siteEvent(503)] }), run);
    const text = renderProposal(record, { ts: 'x', rcaId: record.rcaId, decision: 'APPROVED', reviewer: 'Maria', note: 'reviewed' });
    expect(text).toContain('Classification approved by a human.');
  });
});

test.describe('Audit trail', () => {
  test('[RCA] collect, analyze, review and proposal stages leave an ordered, append-only trail', async () => {
    const dir = tmp();
    writeBundle(dir, [makeFailure({ network: [siteEvent(503)] })]);
    const id = analyze(dir).records[0]?.rcaId as string;
    recordReview(dir, { rcaId: id, decision: 'REJECTED', reviewer: 'Maria Asghar', note: 'Need a re-run before I accept this.' });
    writeProposals(dir);
    const before = readFileSync(path.join(dir, 'audit.jsonl'), 'utf8');
    appendFileSync(path.join(dir, 'audit.jsonl'), '');
    const stages = before.trim().split('\n').map((l) => (JSON.parse(l) as { stage: string }).stage);
    expect(stages).toEqual(['analyze', 'review', 'analyze', 'proposal']);
  });
});
