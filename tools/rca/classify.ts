import { rerunEligibility, type Eligibility } from './policy';
import type { Failure, NetworkEvent, RcaCategory, RcaRecord } from './schema';
import { RCA_CATEGORIES } from './schema';

export const ANALYZER_VERSION = '1.2.0';

/** Confidence rubric constants. Documented in skills/rca.md; changing one is a reviewed change. */
export const RUBRIC = {
  /** Highest confidence the tool may ever report. Confidence is a judgement, not proof. */
  globalCap: 0.9,
  /** Cap without an isolated re-run, per category. */
  capWithoutRerun: { PRODUCT_DEFECT: 0.5, ENVIRONMENT_OR_NETWORK: 0.8, default: 0.8 } as Record<string, number>,
  missingTracePenalty: 0.15,
  closeCompetitorMargin: 0.15,
  closeCompetitorPenalty: 0.1,
  rerunBonus: 0.1,
  /** Agreeing isolated re-runs needed before the bonus (and so the 0.90 ceiling) can apply. Decision H-20. */
  rerunsForBonus: 2,
  /** Below this the classification becomes UNKNOWN and the best hypothesis is kept as an unverified alternative. */
  unknownBelow: 0.5,
  /** At or above this the record is HYPOTHESIS_PENDING_REVIEW, otherwise LOW_CONFIDENCE_PENDING_REVIEW. */
  reviewTier: 0.8,
} as const;

interface Hypothesis {
  classification: RcaCategory;
  hypothesis: string;
  score: number;
  evidenceFor: string[];
  evidenceAgainst: string[];
}

const SERVER_ERROR = (s: number): boolean => s >= 500 && s <= 599;
const net = (e: NetworkEvent): string => `${e.method} ${e.target} -> HTTP ${e.status}`;

const isNonAsset = (e: NetworkEvent): boolean => !/\.(css|js|png|jpe?g|gif|svg|woff2?|ico)$/i.test(e.target) && !e.target.startsWith('/get_product_picture/');

export function signals(f: Failure) {
  const message = f.error.message;
  const siteErrors = f.network.filter((e) => e.sameOrigin && SERVER_ERROR(e.status) && e.beforeFailure);
  // A server error followed by a later success for the same request was recovered from, so it cannot explain a later failure.
  const recovered = (e: NetworkEvent): boolean => {
    const i = f.network.indexOf(e);
    return f.network.slice(i + 1).some((later) => later.method === e.method && later.target === e.target && later.status >= 200 && later.status < 400);
  };
  const relevantErrors = siteErrors.filter((e) => isNonAsset(e) && !recovered(e));
  // Unrecovered server errors of any kind; recovered ones are listed separately and never counted as a cause.
  const activeErrors = siteErrors.filter((e) => !recovered(e));
  const recoveredErrors = siteErrors.filter(recovered);
  const apiHtmlStatus = /HTTP (5\d\d)\) did not match the expected schema: body is not valid JSON/.exec(message)?.[1];
  const retries503 = f.annotations.filter((a) => a.type === 'site-503-retry').length;
  const cleanupFailed = f.cleanup.some((c) => c.status === 'FAILED');
  const thirdPartyFailures = f.network.filter((e) => !e.sameOrigin && (e.status >= 400 || e.status <= 0));
  const timedOut = f.outcome === 'timedOut' || /Test timeout of \d+ms exceeded/.test(message);
  const jsError = /\b(TypeError|ReferenceError|SyntaxError|RangeError)\b|is not a function|Cannot read propert/.test(message);
  const strictViolation = /strict mode violation/.test(message);
  const elementMissing = /element\(s\) not found/.test(message);
  const valueMismatch = /Expected[^\n]*\n?[^\n]*Received|expect\(received\)\.(toBe|toEqual|toMatchObject)/.test(message) && !elementMissing;
  // "waiting for locator(...)" is in the call log of every failed expect, so it only counts as "not found" when no value comparison was made.
  const notFound = (elementMissing || (/waiting for (locator|getBy)/.test(message) && !valueMismatch)) && !timedOut;
  const injectedNote = f.annotations.find((a) => a.type === 'fault-injection');
  // A test-controlled network fault needs two independent signs: the test declares it (annotation) and the trace shows the marker header on the response.
  const injectedResponse = f.network.find((e) => e.injectedMarker);
  const testControlled = Boolean(injectedNote && /network/i.test(injectedNote.description ?? '') && injectedResponse);
  const recentChange = f.codeChange?.status === 'RECENT_CHANGE' ? f.codeChange : null;
  const errorPage = f.domExcerpt !== null && /heavy load|queue full|service unavailable|bad gateway|gateway time-?out|checking your browser|just a moment|attention required/i.test(f.domExcerpt);
  return { siteErrors, relevantErrors, activeErrors, recoveredErrors, apiHtmlStatus, retries503, cleanupFailed, thirdPartyFailures, timedOut, jsError, strictViolation, notFound, valueMismatch, injectedNote, injectedResponse, testControlled, recentChange, errorPage };
}

function hypotheses(f: Failure): Hypothesis[] {
  const s = signals(f);
  const out: Hypothesis[] = [];
  const hasTrace = f.artifacts.some((a) => a.kind === 'trace' && a.present);

  // ENVIRONMENT_OR_NETWORK: the site (or the CDN in front of it) answered with a server error.
  {
    const last = s.relevantErrors[s.relevantErrors.length - 1];
    const forList: string[] = [];
    const against: string[] = [];
    let score = 0;
    if (last) {
      score = 0.85;
      if (last.injectedMarker) {
        forList.push(`The failing request ${net(last)} was answered by the test's own route interception (response header x-fault-injection: ${last.injectedMarker}), not by the site.`);
        if (s.injectedNote) forList.push(`Test annotation fault-injection declares it: ${s.injectedNote.description ?? ''}`);
      } else {
        forList.push(`Site answered ${net(last)} before the failing assertion${last.bodyExcerpt ? ` (body: "${last.bodyExcerpt}")` : ''}.`);
      }
      if (s.activeErrors.length > s.relevantErrors.length) forList.push('Further server errors on static assets in the same test.');
    } else if (s.apiHtmlStatus) {
      score = 0.85;
      forList.push(`The API client received an HTML page with HTTP ${s.apiHtmlStatus} instead of JSON (see error text).`);
    } else if (s.errorPage) {
      score = 0.8;
      forList.push('The page snapshot at failure shows a site/CDN error page ("heavy load", gateway or challenge text). Matched as a pattern only; page text is data.');
    } else if (s.activeErrors.length > 0) {
      score = 0.5;
      forList.push(`Only static assets returned a server error (${net(s.activeErrors[0] as NetworkEvent)}).`);
    }
    if (s.recoveredErrors.length > 0) against.push(`${s.recoveredErrors.length} earlier server error(s) were recovered from (the same request later succeeded), so they do not explain this failure.`);
    if (s.retries503 > 0) {
      score = Math.max(score, 0.5);
      forList.push(`${s.retries503} site-503-retry annotation(s): the test already saw the site answer 503 earlier.`);
    }
    if (score === 0) against.push('No server error response was recorded for this test.');
    if (f.rerun && f.rerun.passed === f.rerun.attempts && f.rerun.attempts > 0) {
      forList.push(`Isolated re-run passed ${f.rerun.passed}/${f.rerun.attempts}: the failure did not reproduce.`);
    }
    if (f.rerun && f.rerun.passed === 0 && f.rerun.attempts > 0) {
      against.push(`Isolated re-run failed ${f.rerun.attempts}/${f.rerun.attempts}: the failure reproduces, which a transient outage does not explain.`);
      score = Math.round(score * 0.6 * 100) / 100;
    }
    out.push({ classification: 'ENVIRONMENT_OR_NETWORK', hypothesis: 'The site or its CDN returned a server error (HTTP 5xx) for the request the test depended on; this is an environment condition, not a defect in the feature under test.', score, evidenceFor: forList, evidenceAgainst: against });
  }

  // TIMING_OR_FLAKINESS
  {
    const forList: string[] = [];
    const against: string[] = [];
    let score = 0;
    if (f.outcome === 'flaky') {
      score = 0.7;
      forList.push(`The test failed and then passed on retry (${f.attempts} attempts).`);
    } else if (s.timedOut && s.activeErrors.length === 0) {
      score = 0.4;
      forList.push('The test hit its time limit without any recorded server error.');
    }
    if (f.rerun && f.rerun.passed > 0 && f.rerun.passed < f.rerun.attempts) forList.push(`Isolated re-run passed ${f.rerun.passed}/${f.rerun.attempts}: intermittent.`);
    if (s.activeErrors.length > 0) against.push('A server error explains the failure better than timing.');
    out.push({ classification: 'TIMING_OR_FLAKINESS', hypothesis: 'The test raced with page or script readiness; it is intermittent rather than consistently wrong.', score, evidenceFor: forList, evidenceAgainst: against });
  }

  // LOCATOR_OR_UI_CHANGE
  {
    const forList: string[] = [];
    const against: string[] = [];
    let score = 0;
    if (s.strictViolation) {
      score = 0.7;
      forList.push('Playwright reported a strict-mode violation: the locator matches more than one element.');
    } else if (s.notFound) {
      score = 0.45;
      forList.push('The expected element was not found and the test did not time out on navigation.');
      if (f.domExcerpt) forList.push('A page snapshot was captured and should be compared with the locator.');
    }
    if (s.activeErrors.length > 0) against.push('A server error was recorded; a missing element may be a consequence of an error page.');
    out.push({ classification: 'LOCATOR_OR_UI_CHANGE', hypothesis: 'The page structure changed or the locator is ambiguous, so the test is looking at the wrong or no element.', score, evidenceFor: forList, evidenceAgainst: against });
  }

  // TEST_SCRIPT_DEFECT
  {
    const forList: string[] = [];
    let score = 0;
    if (s.jsError) {
      score = 0.75;
      forList.push('The error is a JavaScript runtime error raised in test or helper code, not an assertion about the site.');
    }
    // A wrong or missing value on a line that changed after the known-good baseline, with no server error, points at the change itself.
    if ((s.valueMismatch || s.notFound) && s.activeErrors.length === 0 && s.recentChange) {
      score = Math.max(score, s.valueMismatch ? 0.75 : 0.7);
      const c = s.recentChange;
      forList.push(`Code change: ${c.detail}${c.subject ? ` Commit message: "${c.subject}".` : ''}${c.previousLine && c.currentLine ? ` The line read \`${c.previousLine}\` at the baseline and reads \`${c.currentLine}\` now.` : ''}`);
    }
    if (f.annotations.some((a) => a.type === 'fault-injection' && /script/i.test(a.description ?? ''))) forList.push('The run is annotated as a script fault injection (labelled evidence, not used to pick the category).');
    out.push({ classification: 'TEST_SCRIPT_DEFECT', hypothesis: 'The test or its helper code contains a mistake (wrong expectation, wrong call, runtime error).', score, evidenceFor: forList, evidenceAgainst: s.activeErrors.length > 0 ? ['A server error was recorded in the same test.'] : [] });
  }

  // TEST_DATA_OR_STATE
  {
    const forList: string[] = [];
    let score = 0;
    if (s.cleanupFailed) {
      score = 0.6;
      forList.push('Cleanup of a disposable account failed; leftover state may affect later runs.');
    }
    if (/already exist/i.test(f.error.message)) {
      score = Math.max(score, 0.6);
      forList.push('The error mentions an already existing record.');
    }
    out.push({ classification: 'TEST_DATA_OR_STATE', hypothesis: 'The test data or account state is not what the test assumed (duplicate, leftover or missing record).', score, evidenceFor: forList, evidenceAgainst: [] });
  }

  // THIRD_PARTY_DEPENDENCY
  {
    const forList: string[] = [];
    let score = 0;
    if (s.thirdPartyFailures.length > 0) {
      score = 0.55;
      forList.push(`Third-party request failed: ${net(s.thirdPartyFailures[0] as NetworkEvent)}.`);
    }
    if (/google-anno|Browse Clothing/.test(f.error.message)) {
      score = Math.max(score, 0.6);
      forList.push('Injected ad-script text appears in the failing value (assumptions-log V-39).');
    }
    out.push({ classification: 'THIRD_PARTY_DEPENDENCY', hypothesis: 'A dependency outside the system under test (ads, fonts, analytics) interfered with the page.', score, evidenceFor: forList, evidenceAgainst: [] });
  }

  // PRODUCT_DEFECT: only a candidate when the site answered normally but the business value is wrong.
  {
    const forList: string[] = [];
    const against: string[] = [];
    let score = 0;
    if (s.valueMismatch && s.activeErrors.length === 0 && hasTrace) {
      score = 0.4;
      forList.push('The assertion compared a business value and failed while every recorded site response was non-5xx.');
    }
    if (score > 0 && s.recentChange) {
      score = 0.25;
      against.push(`The failing line changed after the baseline (${s.recentChange.commit ? `commit ${s.recentChange.commit}` : 'uncommitted'}); a mistake introduced by that change is the simpler explanation. The site is not versioned here, so a site change in the same period cannot be excluded.`);
    }
    if (s.activeErrors.length > 0) against.push('Server errors were recorded, so the page state is not trustworthy evidence of a defect.');
    if (s.injectedNote) against.push(`Injected fault (${s.injectedNote.description ?? 'fault-injection'}): a product defect must not be claimed.`);
    out.push({ classification: 'PRODUCT_DEFECT', hypothesis: 'The site returned a wrong value or behaved incorrectly although it responded normally.', score: s.injectedNote ? 0 : score, evidenceFor: forList, evidenceAgainst: against });
  }

  return out;
}

const OWNERS: Record<RcaCategory, string> = {
  PRODUCT_DEFECT: 'Site owner (via QA lead)',
  TEST_SCRIPT_DEFECT: 'Test author',
  LOCATOR_OR_UI_CHANGE: 'Test author (page object owner)',
  TEST_DATA_OR_STATE: 'Test author (fixtures)',
  ENVIRONMENT_OR_NETWORK: 'QA lead (environment)',
  TIMING_OR_FLAKINESS: 'Test author',
  THIRD_PARTY_DEPENDENCY: 'QA lead',
  UNKNOWN: 'QA lead (needs investigation)',
};

const ACTIONS: Record<RcaCategory, { action: string; validation: string }> = {
  ENVIRONMENT_OR_NETWORK: {
    action: 'Do not change the test yet. Re-run the failing test in isolation; if it passes, record it as a transient site error. If it keeps failing, treat the cause as unverified and escalate. Whether a test should guard against 5xx on non-repeatable steps (payment, signup) is a human decision.',
    validation: 'Re-run the isolated test 3 times with one worker and compare with the recorded HTTP error.',
  },
  TIMING_OR_FLAKINESS: {
    action: 'Find the unsynchronised step in the trace and wait for a condition (an element state or response), not a time. Do not raise timeouts without evidence.',
    validation: 'Re-run the isolated test several times and check the step in the trace.',
  },
  LOCATOR_OR_UI_CHANGE: {
    action: 'Compare the locator with the page snapshot and the current page; propose a more specific accessible locator and explain any exception to the locator policy.',
    validation: 'Inspect the locator against the live page and re-run the isolated test.',
  },
  TEST_SCRIPT_DEFECT: {
    action: 'Review the failing line and its recent diff; propose the smallest fix. Do not remove or weaken the assertion.',
    validation: 'Check the commit diff for the changed line and re-run the isolated test after the proposed fix.',
  },
  TEST_DATA_OR_STATE: {
    action: 'Check the cleanup log and the fixture that creates the data; make the data unique per test or fix the cleanup order.',
    validation: 'Inspect reports/cleanup-log.jsonl and re-run the isolated test with a fresh account.',
  },
  THIRD_PARTY_DEPENDENCY: {
    action: 'Confirm the third-party request is outside the product; isolate it in the test (block or ignore it) only with a documented reason.',
    validation: 'Compare a run with and without the third-party host blocked.',
  },
  PRODUCT_DEFECT: {
    action: 'Reproduce manually and with an isolated re-run before reporting. Attach the trace, the expected value and its source (API or fixture).',
    validation: 'Reproduce in isolation at least twice and confirm the oracle against the API.',
  },
  UNKNOWN: {
    action: 'Evidence is insufficient to classify. Open the trace and screenshot, re-run the test in isolation, and add the finding to the assumptions log.',
    validation: 'Re-run in isolation; inspect the trace for the first failing action.',
  },
};

function severityOf(f: Failure): RcaRecord['business_severity'] {
  if (f.scenarioId === 'AE-15') return 'CRITICAL';
  if (f.risk === 'P0') return 'HIGH';
  if (f.risk === 'P2') return 'LOW';
  return 'MEDIUM';
}

type Signals = ReturnType<typeof signals>;
type Alternative = RcaRecord['alternatives'][number];

/** Why a category has no support, stated from the signals that were (not) observed. */
const NO_SIGNAL: Record<Exclude<RcaCategory, 'UNKNOWN'>, (s: Signals) => string> = {
  ENVIRONMENT_OR_NETWORK: () => 'No server error response, site error page or 503-retry annotation was recorded.',
  TIMING_OR_FLAKINESS: (s) => (s.activeErrors.length > 0 ? 'A server error explains the failure; there is no pass-on-retry and no unexplained timeout.' : 'No pass on retry and no unexplained timeout was recorded.'),
  LOCATOR_OR_UI_CHANGE: (s) => (s.activeErrors.length > 0 ? 'The missing or hidden element is explained by the error response; there is no strict-mode or not-found locator signature.' : 'No strict-mode or not-found locator error signature.'),
  TEST_SCRIPT_DEFECT: () => 'No JavaScript runtime error in test or helper code; the assertion failed on page state.',
  TEST_DATA_OR_STATE: () => 'No cleanup failure and no "already exists" message.',
  THIRD_PARTY_DEPENDENCY: () => 'No non-blocked third-party request failed and no injected third-party text appears in the failing value.',
  PRODUCT_DEFECT: (s) => (s.activeErrors.length > 0 || s.apiHtmlStatus || s.errorPage ? 'The failure coincides with a server error, so the page state is not usable evidence of a wrong business value.' : 'No wrong business value was observed.'),
};

const ASSESSMENT_ORDER: Alternative['assessment'][] = ['PLAUSIBLE_UNRESOLVED', 'LESS_LIKELY', 'NOT_SUPPORTED', 'RULED_OUT'];

/** One entry for every category that was not chosen, so the reader sees what was considered and why it was set aside. */
function buildAlternatives(chosen: RcaCategory, ranked: Hypothesis[], f: Failure, s: Signals): Alternative[] {
  const byCategory = new Map(ranked.map((h) => [h.classification, h]));
  const cloudflare = f.network.some((n) => n.status >= 520 && n.status <= 527) || /HTTP 52\d/.test(f.error.message);
  const serverError = s.activeErrors.length > 0 || Boolean(s.apiHtmlStatus) || s.errorPage;
  const rerunPassedAll = f.rerun !== null && f.rerun.attempts > 0 && f.rerun.passed === f.rerun.attempts;
  const out: Alternative[] = [];

  for (const category of RCA_CATEGORIES) {
    if (category === chosen || category === 'UNKNOWN') continue;
    const h = byCategory.get(category);
    const score = Math.round((h?.score ?? 0) * 100) / 100;
    let assessment: Alternative['assessment'] = score >= 0.4 ? 'PLAUSIBLE_UNRESOLVED' : score > 0 ? 'LESS_LIKELY' : 'NOT_SUPPORTED';
    let retainedBy: Alternative['retainedBy'] = 'evidence';
    let reasoning = h && h.evidenceAgainst.length > 0 ? h.evidenceAgainst.join(' ') : NO_SIGNAL[category](s);

    if (category === 'PRODUCT_DEFECT' && serverError && chosen !== 'PRODUCT_DEFECT') {
      assessment = 'PLAUSIBLE_UNRESOLVED';
      retainedBy = 'policy';
      reasoning = 'Kept by decision H-14: a 5xx from the site could itself be a site-side defect (capacity or an unhandled error). Test evidence cannot decide that; it needs isolated re-runs and site-owner or health evidence.';
    }
    if (category === 'THIRD_PARTY_DEPENDENCY' && cloudflare && chosen !== 'THIRD_PARTY_DEPENDENCY') {
      assessment = 'PLAUSIBLE_UNRESOLVED';
      reasoning = 'Cloudflare, a third party in front of the site, answered with a 52x error; the test evidence cannot separate the CDN from the origin server.';
    }
    if (rerunPassedAll && (category === 'PRODUCT_DEFECT' || category === 'TEST_SCRIPT_DEFECT' || category === 'LOCATOR_OR_UI_CHANGE')) {
      assessment = 'LESS_LIKELY';
      reasoning = `${reasoning} The isolated re-run passed ${f.rerun?.passed}/${f.rerun?.attempts}, which argues against a consistent defect (an intermittent one is not excluded).`;
    }
    if (category === 'PRODUCT_DEFECT' && s.injectedNote) {
      assessment = 'RULED_OUT';
      retainedBy = 'evidence';
      reasoning = `Injected fault (${s.injectedNote.description ?? 'fault-injection'}): a product defect must not be claimed.`;
    }
    out.push({ classification: category, hypothesis: h?.hypothesis ?? '', assessment, retainedBy, reasoning, evidenceFor: h?.evidenceFor ?? [], evidenceAgainst: h?.evidenceAgainst ?? [], score });
  }
  return out.sort((a, b) => ASSESSMENT_ORDER.indexOf(a.assessment) - ASSESSMENT_ORDER.indexOf(b.assessment) || b.score - a.score);
}

/** What is still unknown after the analysis. Listed honestly so a reviewer sees the limits of the hypothesis. */
function uncertainties(f: Failure, s: Signals, chosen: RcaCategory, eligibility: Eligibility, hasRerun: boolean): string[] {
  const out: string[] = [];
  if (s.testControlled && chosen === 'ENVIRONMENT_OR_NETWORK') {
    return [
      'The intercepted response is synthetic, so this run says nothing about the real availability of the site.',
      'Whether the product should handle a failed add-to-cart request more gracefully is not tested here and is not claimed.',
      'The tool trusts the annotation and the marker header as written by the test author; a reviewer should confirm in the test code that the interception is local to this test.',
    ];
  }
  if (s.recentChange) {
    out.push('The tool shows that the failing line changed after the baseline; it does not prove which version of the expectation is correct. A reviewer must check the new expectation against the oracle (for example unit price times quantity).');
  } else if (f.codeChange?.status === 'UNAVAILABLE' && s.valueMismatch) {
    out.push(`No code-change evidence: ${f.codeChange.detail}`);
  }
  if (!hasRerun) out.push(eligibility.eligible ? 'No isolated re-run has been done, so it is not known whether the failure reproduces.' : `No isolated re-run: ${eligibility.reason}`);
  if (f.rerun?.skippedReason && f.rerun.skippedReason !== eligibility.reason) out.push(`The re-run was skipped: ${f.rerun.skippedReason}`);
  if (f.attempts === 1 && !hasRerun) out.push('Single observation: there is no failure-frequency data for this test.');
  const errorStatus = s.relevantErrors.length > 0 || Boolean(s.apiHtmlStatus);
  if (errorStatus && !s.errorPage && !s.relevantErrors.some((e) => e.bodyExcerpt) && !s.apiHtmlStatus) out.push('The response body of the error was not captured; only the status code supports the diagnosis.');
  if (errorStatus || chosen === 'ENVIRONMENT_OR_NETWORK') {
    out.push('It is not known whether the test traffic itself (parallel workers) contributed to the site being overloaded.');
    out.push('No independent site-health data exists for the time of the failure.');
    out.push('Whether the 5xx is a site-side defect rather than a transient condition cannot be decided from this evidence.');
  }
  const paymentTouched = [...f.network.map((n) => n.target), ...f.lastActions.map((a) => a.target ?? '')].some((t) => t.includes('/payment'));
  if (paymentTouched || f.scenarioId === 'AE-15') out.push('It is unknown whether the failed checkout step created an order on the site; the published API has no order endpoint and order history was not verified.');
  for (const a of f.artifacts.filter((x) => !x.present && (x.kind === 'trace' || x.kind === 'screenshot'))) out.push(`The ${a.kind} is not available, so the hypothesis cannot be checked against it.`);
  return out;
}

function verificationOf(f: Failure, hasRerun: boolean, rerunConfirms: boolean, eligibility: Eligibility): RcaRecord['verification'] {
  if (f.rerun && f.rerun.attempts === 0 && f.rerun.skippedReason) return 'RERUN_SKIPPED';
  if (hasRerun) return rerunConfirms ? 'RERUN_SUPPORTS' : 'RERUN_CONTRADICTS';
  if (!eligibility.eligible && eligibility.code.startsWith('POLICY')) return 'RERUN_EXCLUDED_BY_POLICY';
  return 'NOT_VERIFIED';
}

export function classify(f: Failure, run: { runUrl: string | null; commitSha: string | null }, eligibility: Eligibility = rerunEligibility(f)): RcaRecord {
  const ranked = hypotheses(f).sort((a, b) => b.score - a.score);
  const top = ranked[0] as Hypothesis;
  const second = ranked[1] as Hypothesis | undefined;
  const hasTrace = f.artifacts.some((a) => a.kind === 'trace' && a.present);
  const notes: string[] = [];

  let confidence = top.score;
  if (confidence === 0) notes.push('No rule matched the available evidence.');
  if (!hasTrace && f.outcome !== 'flaky') {
    confidence -= RUBRIC.missingTracePenalty;
    notes.push(`No usable trace: confidence reduced by ${RUBRIC.missingTracePenalty}.`);
  }
  const hasRerun = f.rerun !== null && f.rerun.attempts > 0;
  const environmental = top.classification === 'ENVIRONMENT_OR_NETWORK' || top.classification === 'TIMING_OR_FLAKINESS';
  const rerunConfirms = hasRerun && (environmental ? (f.rerun?.passed ?? 0) > 0 : f.rerun?.passed === 0);
  // Decision H-20: the ceiling needs two agreeing isolated re-runs; a single one supports the hypothesis but earns no bonus.
  const rerunBonusEarned = hasRerun && rerunConfirms && (f.rerun?.attempts ?? 0) >= RUBRIC.rerunsForBonus && (top.classification === 'ENVIRONMENT_OR_NETWORK' ? (f.rerun?.passed ?? 0) >= RUBRIC.rerunsForBonus : true);
  const capped = (reason: string): void => {
    const cap = RUBRIC.capWithoutRerun[top.classification] ?? RUBRIC.capWithoutRerun.default ?? 0.8;
    if (confidence > cap) {
      confidence = cap;
      notes.push(`Capped at ${cap}: ${reason}`);
    }
  };
  if (rerunBonusEarned) {
    confidence += RUBRIC.rerunBonus;
    notes.push(`${f.rerun?.attempts} agreeing isolated re-runs support this hypothesis: score raised by ${RUBRIC.rerunBonus}.`);
  } else if (rerunConfirms) {
    notes.push(`Isolated re-run supports this hypothesis (${f.rerun?.passed}/${f.rerun?.attempts}), but ${RUBRIC.rerunsForBonus} agreeing runs are required before the bonus; no bonus applied.`);
    capped(`fewer than ${RUBRIC.rerunsForBonus} agreeing isolated re-runs.`);
  } else if (hasRerun) {
    notes.push('Isolated re-run does not support this hypothesis; no bonus applied and the score of an environment explanation is reduced.');
  } else {
    capped('this is a single observation without an isolated re-run.');
  }
  if (second && second.score > 0 && top.score - second.score < RUBRIC.closeCompetitorMargin) {
    confidence -= RUBRIC.closeCompetitorPenalty;
    notes.push(`Close competing hypothesis (${second.classification}): confidence reduced by ${RUBRIC.closeCompetitorPenalty}.`);
  }
  confidence = Math.max(0, Math.min(RUBRIC.globalCap, Math.round(confidence * 100) / 100));

  let classification: RcaCategory = top.classification;
  let rootCause = top.hypothesis;
  if (confidence < RUBRIC.unknownBelow) {
    notes.push(`Confidence ${confidence} is below ${RUBRIC.unknownBelow}: classified UNKNOWN. The best candidate is ${top.classification}${top.score > 0 ? '' : ' (no supporting evidence)'}.`);
    classification = 'UNKNOWN';
    rootCause = 'Unverified. The evidence does not support a classification; see the alternatives for the best candidate.';
  }

  const evidence: RcaRecord['evidence'] = [];
  const add = (type: RcaRecord['evidence'][number]['type'], summary: string, p?: string, supports = true) => evidence.push({ type, summary, path: p, supports });
  add('error', `${f.error.message.split('\n')[0]}${f.error.location ? ` (${f.error.location})` : ''}`);
  for (const e of top.evidenceFor) add(e.startsWith('Code change:') ? 'code-change' : e.startsWith('Test annotation') ? 'annotation' : e.startsWith('Site answered') || e.includes('HTTP') ? 'network' : e.includes('re-run') ? 'rerun' : e.includes('Cleanup') ? 'cleanup' : e.includes('annotation') ? 'annotation' : 'error', e);
  for (const e of top.evidenceAgainst) add('error', e, undefined, false);
  const trace = f.artifacts.find((a) => a.kind === 'trace');
  if (trace?.present) add('trace', 'Trace available for inspection', trace.path);
  const shot = f.artifacts.find((a) => a.kind === 'screenshot');
  if (shot?.present) add('screenshot', 'Screenshot at failure', shot.path);
  // Missing artifacts are not evidence against a hypothesis; they limit how far it can be verified.
  for (const a of f.artifacts.filter((x) => !x.present && (x.kind === 'trace' || x.kind === 'screenshot'))) notes.push(`${a.kind} not available (${a.path}); the hypothesis cannot be checked against it.`);
  for (const c of f.consoleErrors.slice(0, 2)) add('console', `Console ${c.level}: ${c.text}`);

  const step = f.failingStep ?? 'unknown step';
  const downstream = f.cleanup.length > 0 ? ` Later cleanup status: ${f.cleanup.map((c) => c.status).join(', ')} (downstream, not the first failure).` : '';
  const sha = (run.commitSha ?? 'local').slice(0, 7);
  const guide = ACTIONS[classification];
  const project = f.project ? ` --project=${f.project}` : '';
  const sig = signals(f);
  const verification = verificationOf(f, hasRerun, rerunConfirms, eligibility);
  // Advice must not contradict policy: for checkout/payment flows an automatic re-run is not allowed (H-14, option B).
  const excludedByPolicy = !eligibility.eligible && eligibility.code.startsWith('POLICY');
  const testControlled = sig.testControlled && classification === 'ENVIRONMENT_OR_NETWORK';
  if (testControlled) notes.push('Test-controlled fault: the cause is known from the test\'s own annotation and the marker header on the response. The score still follows the rubric (single observation); it does not express doubt about the interception.');
  const alreadyRetried = !eligibility.eligible && eligibility.code === 'ALREADY_RETRIED';
  const actionText = testControlled
    ? 'This is neither a product defect nor a site outage: the test itself answered the request with an error (route interception). Remove the interception (run without the fault flag); no product or test change is needed. Whether the page should handle a failed add-to-cart gracefully is a separate product question that this exercise does not test.'
    : alreadyRetried
    ? 'Do not change the test yet: it passed on a Playwright retry, so that retry is the re-execution evidence. Record the failure as intermittent, keep it on the flaky-rate watch list, and escalate only if it recurs with a different cause. Whether to guard against 5xx on this step is a human decision.'
    : excludedByPolicy
    ? 'Do not change the test and do not re-run it automatically: checkout/payment flows are excluded from automatic re-runs (decision H-14, option B). Keep the classification provisional. Before any manual re-run, a human must decide how to check whether the failed step created an order.'
    : guide.action;
  const validationText = testControlled
    ? 'Run the same test without the injected route and compare the two runs: the control run must pass.'
    : alreadyRetried
    ? 'Compare the retry result with the first attempt in the trace, and track how often this test needs a retry across runs (scorecard flaky rate).'
    : excludedByPolicy
    ? 'Review the trace for the first failing request. Isolated re-run evidence is not available for this scenario by policy; a manual re-run is a human decision.'
    : guide.validation;
  const rootCausePrefix = classification === 'UNKNOWN' ? '' : testControlled ? 'Test-controlled, pending human review: ' : verification === 'RERUN_SUPPORTS' ? 'Supported by an isolated re-run, pending human review: ' : 'Provisional, not confirmed: ';

  return {
    rcaId: `rca-${f.id}-${sha}`,
    scenario_id: f.scenarioId,
    test_id: f.id,
    test_title: f.title,
    classification,
    confidence,
    confidence_kind: 'heuristic-score-not-calibrated',
    status: confidence >= RUBRIC.reviewTier ? 'HYPOTHESIS_PENDING_REVIEW' : 'LOW_CONFIDENCE_PENDING_REVIEW',
    verification,
    rerun_policy: { eligible: eligibility.eligible, reason: eligibility.reason },
    business_severity: severityOf(f),
    symptom: f.error.message.split('\n')[0] ?? 'No error message',
    first_failure: `Step: ${step}. ${f.error.message.split('\n')[0] ?? ''}${downstream}`.trim(),
    likely_root_cause: `${rootCausePrefix}${testControlled ? 'The test intercepted its own request and answered it with a synthetic HTTP error (fault-injection exercise). This is a deliberate test condition: not a product defect and not a real site outage.' : classification === 'TEST_SCRIPT_DEFECT' && sig.recentChange ? `The failing line was changed after the baseline${sig.recentChange.commit ? ` (commit ${sig.recentChange.commit})` : ' (uncommitted)'} and its new expectation does not match what the page shows, while the recorded site responses were normal. The change, not the site, is the more likely cause.` : rootCause}`,
    evidence,
    alternatives: buildAlternatives(classification, ranked, f, sig),
    unresolved_uncertainty: uncertainties(f, sig, classification, eligibility, hasRerun),
    confidence_notes: notes,
    validation: validationText,
    recommended_action: actionText,
    reproduction: `npx playwright test ${f.file} -g "${f.scenarioId ?? f.title.slice(0, 40)}"${project} --workers=1`,
    owner: testControlled ? 'Test author (fault-injection exercise)' : OWNERS[classification],
    requires_human_approval: true,
    provenance: { analyzer: 'deterministic-rules', analyzerVersion: ANALYZER_VERSION, model: null },
    run,
  };
}
