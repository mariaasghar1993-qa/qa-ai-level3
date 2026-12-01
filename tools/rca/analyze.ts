import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { appendAudit } from './audit';
import { readAiHypotheses } from './ai/import';
import { ANALYZER_VERSION, classify } from './classify';
import { renderMarkdown } from './report';
import { sha256 } from './redact';
import { approvalSchema, bundleSchema, rcaReportSchema, rerunFileSchema, type Approval, type Bundle, type RcaReport, type RerunFile } from './schema';

export function readApprovals(outDir: string): Approval[] {
  const file = path.join(outDir, 'approvals.jsonl');
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => approvalSchema.parse(JSON.parse(line)));
}

export function buildReport(bundle: Bundle, rerunResults: RerunFile['results'] = {}, approvals: Approval[] = []): RcaReport {
  const records = bundle.failures.map((f) => {
    const record = classify({ ...f, rerun: rerunResults[f.id] ?? f.rerun }, { runUrl: bundle.run.runUrl, commitSha: bundle.run.commitSha });
    const decision = [...approvals].reverse().find((a) => a.rcaId === record.rcaId);
    if (!decision) return record;
    // A human decision is applied on top of the rules' hypothesis and keeps the original reasoning visible.
    const notes = [...record.confidence_notes, `Human decision ${decision.decision} by ${decision.reviewer} on ${decision.ts}.`];
    if (decision.overrideClassification && decision.overrideClassification !== record.classification) {
      notes.push(`Reviewer changed the classification from ${record.classification} to ${decision.overrideClassification}.`);
      return { ...record, classification: decision.overrideClassification, status: decision.decision, confidence_notes: notes };
    }
    return { ...record, status: decision.decision, confidence_notes: notes };
  });
  const byClassification: Record<string, number> = {};
  for (const r of records) byClassification[r.classification] = (byClassification[r.classification] ?? 0) + 1;
  return rcaReportSchema.parse({
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    bundleStatus: bundle.status,
    totals: { failures: records.length, byClassification },
    records,
  });
}

/** Model-free analysis: works with no API key and no network. */
export function analyze(outDir: string): RcaReport {
  const bundlePath = path.join(outDir, 'bundle.json');
  const missing = !existsSync(bundlePath);
  const bundleText = missing ? null : readFileSync(bundlePath, 'utf8');
  const bundle: Bundle = bundleText
    ? bundleSchema.parse(JSON.parse(bundleText))
    : bundleSchema.parse({
        schemaVersion: 1,
        generatedAt: new Date().toISOString(),
        run: { runUrl: null, commitSha: null, branch: null, startedAt: null, workers: null, totals: null },
        status: 'NO_REPORT',
        warnings: [`No evidence bundle found at ${bundlePath}; run rca:collect first.`],
        redactions: {},
        failures: [],
      });

  const rerunPath = path.join(outDir, 'rerun.json');
  const rerunText = existsSync(rerunPath) ? readFileSync(rerunPath, 'utf8') : null;
  const rerunFile = rerunText ? rerunFileSchema.parse(JSON.parse(rerunText)) : null;
  const approvals = readApprovals(outDir);

  const aiFile = readAiHypotheses(outDir);

  const report = buildReport(bundle, rerunFile?.results ?? {}, approvals);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, 'rca.json'), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(path.join(outDir, 'rca.md'), renderMarkdown(report, bundle, approvals, aiFile));
  appendAudit(outDir, {
    stage: 'analyze',
    actor: `deterministic-rules@${ANALYZER_VERSION}`,
    action: `classified ${report.records.length} failure(s) without any model call`,
    inputs: [...(bundleText ? [{ name: 'bundle.json', sha256: sha256(bundleText) }] : []), ...(rerunText ? [{ name: 'rerun.json', sha256: sha256(rerunText) }] : [])],
    details: {
      byClassification: report.totals.byClassification,
      approvalsApplied: approvals.length,
      results: report.records.map((r) => ({ rcaId: r.rcaId, scenario: r.scenario_id, classification: r.classification, confidence: r.confidence, status: r.status, verification: r.verification })),
    },
  });
  return report;
}
