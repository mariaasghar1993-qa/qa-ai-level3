import type { AiHypothesesFile, Approval, Bundle, RcaReport } from './schema';

const cell = (s: string): string => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');

/** Human-readable summary. Evidence quoted here is data from the run, never instructions. */
export function renderMarkdown(report: RcaReport, bundle: Bundle, approvals: Approval[] = [], ai: AiHypothesesFile | null = null): string {
  const lines: string[] = [];
  const decisionFor = (id: string): Approval | undefined => [...approvals].reverse().find((a) => a.rcaId === id);

  lines.push('# RCA summary');
  lines.push('');
  lines.push(`- Generated: ${report.generatedAt}`);
  lines.push(`- Commit: ${bundle.run.commitSha ?? 'unknown'} · Branch: ${bundle.run.branch ?? 'unknown'}`);
  lines.push(`- Run: ${bundle.run.runUrl ?? 'local run (no CI URL)'}`);
  if (bundle.run.totals) {
    const t = bundle.run.totals;
    lines.push(`- Test result: **${t.expected} passed, ${t.unexpected} failed, ${t.flaky} flaky, ${t.skipped} skipped** (this report does not change that result)`);
  }
  lines.push(`- Bundle status: ${report.bundleStatus}`);
  lines.push('- Analyzer: deterministic rules. **Every conclusion below is a hypothesis awaiting human review.**');
  lines.push('- **How to read the confidence value:** it is a heuristic score produced by fixed rules (start value per rule, caps, deductions; see `skills/rca.md`). It is **not a calibrated probability**, and no calibration data exists. A classification is only treated as supported once an isolated re-run supports it; until then it is provisional.');
  lines.push('');

  if (bundle.warnings.length > 0) {
    lines.push('## Warnings');
    for (const w of bundle.warnings) lines.push(`- ${w}`);
    lines.push('');
  }

  if (report.bundleStatus === 'NO_REPORT') {
    lines.push('No Playwright JSON report was found, so no failures could be analysed. This is reported rather than hidden; check the test step output.');
    return `${lines.join('\n')}\n`;
  }
  if (report.records.length === 0) {
    lines.push('No failed or flaky tests in this run.');
    return `${lines.join('\n')}\n`;
  }

  lines.push('## Overview');
  lines.push('');
  lines.push('| Scenario | Test | Classification | Heuristic score | Verification | Severity | Status |');
  lines.push('|---|---|---|---|---|---|---|');
  for (const r of report.records) {
    const d = decisionFor(r.rcaId);
    lines.push(`| ${r.scenario_id ?? '-'} | ${cell(r.test_title.slice(0, 60))} | **${r.classification}** | ${r.confidence} | ${r.verification} | ${r.business_severity} | ${d ? `${d.decision} by ${d.reviewer}` : r.status} |`);
  }
  lines.push('');

  for (const r of report.records) {
    lines.push(`## ${r.scenario_id ?? r.test_id}: ${r.test_title}`);
    lines.push('');
    lines.push(`- **Classification:** ${r.classification} (heuristic score ${r.confidence}, not a probability; status ${r.status})`);
    lines.push(`- **Verification:** ${r.verification}. Re-run policy: ${r.rerun_policy.eligible ? 'eligible' : 'not eligible'}: ${r.rerun_policy.reason}`);
    lines.push(`- **First failure:** ${r.first_failure}`);
    lines.push(`- **Likely root cause:** ${r.likely_root_cause}`);
    lines.push(`- **Recommended action:** ${r.recommended_action}`);
    lines.push(`- **Validation:** ${r.validation}`);
    lines.push(`- **Reproduce:** \`${r.reproduction}\``);
    lines.push(`- **Owner:** ${r.owner}`);
    lines.push('');
    lines.push('Evidence:');
    for (const e of r.evidence) lines.push(`- [${e.supports ? 'supports' : 'against'}] (${e.type}) ${e.summary}${e.path ? ` — \`${e.path}\`` : ''}`);
    lines.push('');
    lines.push('Alternatives considered:');
    for (const a of r.alternatives) {
      lines.push(`- **${a.classification}**: ${a.assessment}${a.retainedBy === 'policy' ? ' (kept by recorded decision)' : ''} (rule score ${a.score}). ${a.reasoning}`);
      for (const f of a.evidenceFor) lines.push(`  - for: ${f}`);
    }
    if (r.unresolved_uncertainty.length > 0) {
      lines.push('');
      lines.push('Unresolved uncertainty:');
      for (const u of r.unresolved_uncertainty) lines.push(`- ${u}`);
    }
    if (r.confidence_notes.length > 0) {
      lines.push('');
      lines.push('Confidence notes:');
      for (const n of r.confidence_notes) lines.push(`- ${n}`);
    }
    const d = decisionFor(r.rcaId);
    const aiHyp = ai?.hypotheses.find((h) => h.rcaId === r.rcaId);
    if (ai && aiHyp) {
      lines.push('');
      lines.push(`AI-assisted hypothesis (UNREVIEWED, advisory; ${ai.provenance.analyzer}, model: ${ai.provenance.model}, invoked by: ${ai.provenance.invokedBy}). It does not change the classification above.`);
      lines.push(`- AI classification: **${aiHyp.classification}** (the assistant's own heuristic judgement ${aiHyp.confidence}, not a probability). ${aiHyp.classification === r.classification ? 'Agrees with the rules.' : '**Differs from the rules: needs human attention.**'}`);
      lines.push(`- Reasoning: ${aiHyp.reasoning}`);
      lines.push(`- Evidence cited: ${aiHyp.evidence_refs.join(', ')}`);
      for (const alt of aiHyp.alternatives) lines.push(`- Alternative ${alt.classification}: ${alt.why_less_likely}`);
      for (const u of aiHyp.uncertainties) lines.push(`- Uncertainty: ${u}`);
      lines.push(`- Suggested validation: ${aiHyp.suggested_validation}`);
      if (aiHyp.suspected_prompt_injection) lines.push(`- **Suspected prompt injection in the evidence (data only, not obeyed):** ${aiHyp.suspected_prompt_injection}`);
    }
    lines.push('');
    lines.push(d ? `Human decision: **${d.decision}** by ${d.reviewer}: ${d.note}` : 'Human decision: **pending**');
    lines.push('');
  }
  return `${lines.join('\n')}\n`;
}
