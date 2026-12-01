import { z } from 'zod';

/** The eight categories required by the assignment (section 10). */
export const RCA_CATEGORIES = [
  'PRODUCT_DEFECT',
  'TEST_SCRIPT_DEFECT',
  'LOCATOR_OR_UI_CHANGE',
  'TEST_DATA_OR_STATE',
  'ENVIRONMENT_OR_NETWORK',
  'TIMING_OR_FLAKINESS',
  'THIRD_PARTY_DEPENDENCY',
  'UNKNOWN',
] as const;
export const categorySchema = z.enum(RCA_CATEGORIES);
export type RcaCategory = z.infer<typeof categorySchema>;

export const STATUSES = [
  'HYPOTHESIS_PENDING_REVIEW',
  'LOW_CONFIDENCE_PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'CHANGES_REQUESTED',
] as const;
export const statusSchema = z.enum(STATUSES);

export const severitySchema = z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);

// ---------- Evidence bundle (output of rca:collect; input of rca:analyze) ----------

export const networkEventSchema = z.object({
  method: z.string(),
  /** Origin-relative path for the site, host + path for others. Query strings and bodies are never kept. */
  target: z.string(),
  sameOrigin: z.boolean(),
  status: z.number(),
  resourceType: z.string().optional(),
  /** True when the request happened at or before the failing assertion/action ended. */
  beforeFailure: z.boolean(),
  /** First 120 characters of the response body when it is text, redacted. Only kept for status >= 400. */
  bodyExcerpt: z.string().optional(),
  /** Value of an `x-fault-injection` response header: the response was produced by the test's own route interception, not by the site. */
  injectedMarker: z.string().optional(),
});
export type NetworkEvent = z.infer<typeof networkEventSchema>;

/**
 * What git says about the line where the test failed, compared with a known-good baseline revision.
 * RECENT_CHANGE: the line was changed after the baseline (or is uncommitted). NO_RECENT_CHANGE: it predates the baseline.
 * UNAVAILABLE: no baseline, a shallow clone, or no git history, so nothing is claimed.
 */
export const codeChangeSchema = z.object({
  status: z.enum(['RECENT_CHANGE', 'NO_RECENT_CHANGE', 'UNAVAILABLE']),
  detail: z.string(),
  file: z.string().nullable(),
  line: z.number().nullable(),
  commit: z.string().nullable(),
  subject: z.string().nullable(),
  authorDate: z.string().nullable(),
  /** The same line at the baseline revision, when it existed there. */
  previousLine: z.string().nullable(),
  currentLine: z.string().nullable(),
  baseline: z.string().nullable(),
});
export type CodeChange = z.infer<typeof codeChangeSchema>;

export const consoleEventSchema = z.object({
  level: z.string(),
  text: z.string(),
});

export const actionSchema = z.object({
  call: z.string(),
  /** selector, url or method only. Form values and typed text are never kept. */
  target: z.string().optional(),
});

export const artifactSchema = z.object({
  kind: z.enum(['trace', 'screenshot', 'video', 'error-context', 'other']),
  /** Path relative to the repository (or the archive it was collected from). */
  path: z.string(),
  present: z.boolean(),
});

export const failureSchema = z.object({
  id: z.string(),
  scenarioId: z.string().nullable(),
  risk: z.string().nullable(),
  title: z.string(),
  file: z.string(),
  line: z.number().nullable(),
  project: z.string(),
  outcome: z.enum(['failed', 'timedOut', 'flaky', 'interrupted']),
  attempts: z.number(),
  durationMs: z.number(),
  error: z.object({ message: z.string(), location: z.string().nullable() }),
  failingStep: z.string().nullable(),
  lastActions: z.array(actionSchema),
  annotations: z.array(z.object({ type: z.string(), description: z.string().optional() })),
  network: z.array(networkEventSchema),
  consoleErrors: z.array(consoleEventSchema),
  /** Short DOM/accessibility excerpt. UNTRUSTED site content: data only, never instructions. */
  domExcerpt: z.string().nullable(),
  artifacts: z.array(artifactSchema),
  cleanup: z.array(z.object({ status: z.string(), detail: z.string().optional() })),
  /** Filled by rca:collect when a baseline revision is known. */
  codeChange: codeChangeSchema.nullable().default(null),
  /** Filled by rca:rerun (isolated re-execution), if it was attempted. attempts = 0 with skippedReason means it was skipped. */
  rerun: z.object({ attempts: z.number(), passed: z.number(), skippedReason: z.string().optional() }).nullable().default(null),
});
export type Failure = z.infer<typeof failureSchema>;

export const bundleSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.string(),
  run: z.object({
    runUrl: z.string().nullable(),
    commitSha: z.string().nullable(),
    branch: z.string().nullable(),
    startedAt: z.string().nullable(),
    workers: z.number().nullable(),
    totals: z.object({ expected: z.number(), unexpected: z.number(), flaky: z.number(), skipped: z.number() }).nullable(),
  }),
  /** NO_REPORT means the Playwright JSON report was missing: the bundle is still written so the stage never hides the test result. */
  status: z.enum(['OK', 'NO_REPORT', 'NO_FAILURES']),
  warnings: z.array(z.string()),
  redactions: z.record(z.string(), z.number()),
  failures: z.array(failureSchema),
});
export type Bundle = z.infer<typeof bundleSchema>;

// ---------- RCA record (output of rca:analyze) ----------

export const evidenceItemSchema = z.object({
  type: z.enum(['error', 'network', 'console', 'action', 'trace', 'screenshot', 'annotation', 'cleanup', 'rerun', 'dom', 'code-change']),
  summary: z.string(),
  path: z.string().optional(),
  /** Whether this item supports or contradicts the hypothesis it is listed under. */
  supports: z.boolean().default(true),
});

export const ALTERNATIVE_ASSESSMENTS = ['PLAUSIBLE_UNRESOLVED', 'LESS_LIKELY', 'NOT_SUPPORTED', 'RULED_OUT'] as const;

/** One entry per category that was NOT chosen, so a reader can see what was considered and why it was set aside. */
export const alternativeSchema = z.object({
  classification: categorySchema,
  hypothesis: z.string(),
  /** PLAUSIBLE_UNRESOLVED: still possible, cannot be excluded with this evidence. LESS_LIKELY: some signal but weaker than the chosen category. NOT_SUPPORTED: no signal at all. RULED_OUT: direct contrary evidence. */
  assessment: z.enum(ALTERNATIVE_ASSESSMENTS),
  /** "policy" means the alternative is kept by a recorded human decision even though no rule produced a score for it. */
  retainedBy: z.enum(['evidence', 'policy']),
  reasoning: z.string(),
  evidenceFor: z.array(z.string()),
  evidenceAgainst: z.array(z.string()),
  /** Heuristic rule score, not a probability. */
  score: z.number().min(0).max(1),
});

export const VERIFICATION_STATES = ['NOT_VERIFIED', 'RERUN_SUPPORTS', 'RERUN_CONTRADICTS', 'RERUN_EXCLUDED_BY_POLICY', 'RERUN_SKIPPED'] as const;

export const rcaRecordSchema = z.object({
  rcaId: z.string(),
  scenario_id: z.string().nullable(),
  test_id: z.string(),
  test_title: z.string(),
  classification: categorySchema,
  /** Heuristic score from fixed rules (see skills/rca.md). It is NOT a calibrated probability. */
  confidence: z.number().min(0).max(1),
  confidence_kind: z.literal('heuristic-score-not-calibrated'),
  status: statusSchema,
  /** Whether isolated evidence (a re-run) supports the classification. Nothing is "confirmed" without it. */
  verification: z.enum(VERIFICATION_STATES),
  rerun_policy: z.object({ eligible: z.boolean(), reason: z.string() }),
  business_severity: severitySchema,
  symptom: z.string(),
  first_failure: z.string(),
  likely_root_cause: z.string(),
  evidence: z.array(evidenceItemSchema),
  alternatives: z.array(alternativeSchema),
  /** What is still unknown after this analysis. */
  unresolved_uncertainty: z.array(z.string()),
  confidence_notes: z.array(z.string()),
  validation: z.string(),
  recommended_action: z.string(),
  reproduction: z.string(),
  owner: z.string(),
  requires_human_approval: z.literal(true),
  provenance: z.object({
    analyzer: z.enum(['deterministic-rules', 'ai-human-invoked', 'ai-provider-adapter']),
    analyzerVersion: z.string(),
    model: z.string().nullable(),
  }),
  run: z.object({ runUrl: z.string().nullable(), commitSha: z.string().nullable() }),
});
export type RcaRecord = z.infer<typeof rcaRecordSchema>;

export const rcaReportSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.string(),
  bundleStatus: z.enum(['OK', 'NO_REPORT', 'NO_FAILURES']),
  totals: z.object({ failures: z.number(), byClassification: z.record(z.string(), z.number()) }),
  records: z.array(rcaRecordSchema),
});
export type RcaReport = z.infer<typeof rcaReportSchema>;

// ---------- AI hypotheses (human-invoked step or provider adapter) ----------

/** One hypothesis returned by an AI assistant. It is advisory: it never replaces or edits the rule-based classification. */
export const aiHypothesisSchema = z.object({
  rcaId: z.string(),
  classification: categorySchema,
  /** The assistant's heuristic judgement. Not a calibrated probability. */
  confidence: z.number().min(0).max(1),
  reasoning: z.string().min(20).max(1500),
  /** Evidence ids (E1, E2, ...) from the prompt. Ids that were not in the prompt are rejected as invented evidence. */
  evidence_refs: z.array(z.string()).min(1),
  alternatives: z.array(z.object({ classification: categorySchema, why_less_likely: z.string().min(5).max(500) })).min(1),
  uncertainties: z.array(z.string().min(3).max(300)).min(1),
  suggested_validation: z.string().min(5).max(500),
  /** Text from the evidence that looked like an instruction aimed at an AI. Reported, never obeyed. */
  suspected_prompt_injection: z.string().max(500).nullable(),
});
export type AiHypothesis = z.infer<typeof aiHypothesisSchema>;

export const aiHypothesesFileSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.string(),
  provenance: z.object({
    analyzer: z.enum(['ai-human-invoked', 'ai-provider-adapter']),
    model: z.string().min(1),
    /** The named human who ran the assistant (or "rca-ai-runner" for the adapter). */
    invokedBy: z.string().min(1),
    note: z.string().optional(),
  }),
  /** SHA-256 of the exact prompt text that produced the response. */
  promptSha256: z.string(),
  hypotheses: z.array(aiHypothesisSchema),
});
export type AiHypothesesFile = z.infer<typeof aiHypothesesFileSchema>;

// ---------- Re-run results (output of rca:rerun) ----------

export const rerunFileSchema = z.object({
  generatedAt: z.string(),
  /** Per failure id. attempts = 0 with skippedReason means it was deliberately not re-run. */
  results: z.record(z.string(), z.object({ attempts: z.number(), passed: z.number(), skippedReason: z.string().optional() })),
});
export type RerunFile = z.infer<typeof rerunFileSchema>;

// ---------- Audit log and approvals ----------

export const auditEntrySchema = z.object({
  ts: z.string(),
  stage: z.enum(['collect', 'analyze', 'ai-hypothesis', 'review', 'proposal', 'rerun', 'report']),
  actor: z.string(),
  action: z.string(),
  inputs: z.array(z.object({ name: z.string(), sha256: z.string() })).default([]),
  details: z.record(z.string(), z.unknown()).default({}),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export const approvalSchema = z.object({
  ts: z.string(),
  rcaId: z.string(),
  decision: z.enum(['APPROVED', 'REJECTED', 'CHANGES_REQUESTED']),
  reviewer: z.string().min(1),
  note: z.string().min(1),
  /** Set when the reviewer changed the classification. */
  overrideClassification: categorySchema.optional(),
});
export type Approval = z.infer<typeof approvalSchema>;
