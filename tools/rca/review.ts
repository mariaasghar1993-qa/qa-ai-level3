import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { analyze } from './analyze';
import { appendAudit } from './audit';
import { approvalSchema, rcaReportSchema, RCA_CATEGORIES, type Approval, type RcaCategory } from './schema';

// Names that suggest an automated actor. A decision must come from a named human, never from the tooling or an AI.
const AUTOMATED_NAME = /^(ai|bot|auto|automated|copilot|claude|gpt|rca|rca-?agent|deterministic|system|ci|github-?actions)\b/i;

export interface ReviewInput {
  rcaId: string;
  decision: Approval['decision'];
  reviewer: string;
  note: string;
  overrideClassification?: RcaCategory;
}

/**
 * Records a human decision about one RCA record in approvals.jsonl, then regenerates the report so the decision is visible.
 * Nothing is ever approved automatically: there is no "approve all", and an automated-looking reviewer name is refused.
 */
export function recordReview(outDir: string, input: ReviewInput): Approval {
  const reportPath = path.join(outDir, 'rca.json');
  if (!existsSync(reportPath)) throw new Error(`No ${reportPath}; run rca:analyze first.`);
  const report = rcaReportSchema.parse(JSON.parse(readFileSync(reportPath, 'utf8')));
  const record = report.records.find((r) => r.rcaId === input.rcaId);
  if (!record) throw new Error(`Unknown rcaId "${input.rcaId}". Known ids: ${report.records.map((r) => r.rcaId).join(', ') || '(none)'}`);
  if (AUTOMATED_NAME.test(input.reviewer.trim())) throw new Error(`Reviewer "${input.reviewer}" looks like an automated actor. Decisions must be made by a named human.`);
  if (input.note.trim().length < 10) throw new Error('A decision note of at least 10 characters is required, so the rationale is on record.');
  if (input.overrideClassification && !RCA_CATEGORIES.includes(input.overrideClassification)) throw new Error(`Unknown category ${input.overrideClassification}.`);

  const approval = approvalSchema.parse({ ts: new Date().toISOString(), rcaId: input.rcaId, decision: input.decision, reviewer: input.reviewer.trim(), note: input.note.trim(), overrideClassification: input.overrideClassification });
  appendFileSync(path.join(outDir, 'approvals.jsonl'), `${JSON.stringify(approval)}\n`);
  appendAudit(outDir, {
    stage: 'review',
    actor: approval.reviewer,
    action: `${approval.decision} ${record.scenario_id ?? record.test_id}`,
    details: { rcaId: approval.rcaId, classificationAtReview: record.classification, verificationAtReview: record.verification, override: approval.overrideClassification ?? null, note: approval.note },
  });
  analyze(outDir);
  return approval;
}
