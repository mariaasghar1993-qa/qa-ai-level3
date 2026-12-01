import { readZipEntries } from './zip';
import { createRedactor, truncate, type Redactor } from './redact';
import type { NetworkEvent } from './schema';

// Hosts the UI fixture blocks on purpose (src/fixtures/ui.fixture.ts). Their failures are expected noise, never evidence.
const AD_HOSTS = /(googlesyndication|doubleclick|googleads\.g|adtrafficquality|fundingchoicesmessages|pagead2)/;
// Known standing console noise on the site (assumptions-log V-39): http font stylesheets blocked as mixed content.
const STANDING_NOISE = /(Mixed Content:.*fonts\.googleapis\.com|Failed to load resource: net::ERR_FAILED)/;
const STANDING_HOSTS = /^(fonts\.googleapis\.com|fonts\.gstatic\.com)$/;
const ASSET_TYPES = new Set(['stylesheet', 'script', 'image', 'font', 'media', 'other', 'ping']);

export interface TraceFacts {
  failingCall: string | null;
  failureEnd: number | null;
  /** Wall-clock start of the traced test (ms since epoch), used to check the trace belongs to the recorded result. */
  wallTime: number | null;
  lastActions: Array<{ call: string; target?: string }>;
  network: NetworkEvent[];
  consoleErrors: Array<{ level: string; text: string }>;
}

type Json = Record<string, any>;

function jsonLines(buf: Buffer): Json[] {
  const out: Json[] = [];
  for (const line of buf.toString('utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line) as Json);
    } catch {
      // A truncated last line in a trace is possible; ignore it.
    }
  }
  return out;
}

function hostAndPath(rawUrl: string): { host: string; path: string } {
  try {
    const u = new URL(rawUrl, 'https://placeholder.invalid');
    return { host: u.host, path: u.pathname };
  } catch {
    return { host: '', path: rawUrl.split('?')[0] ?? rawUrl };
  }
}

/** Pure parsing step: takes already-decoded trace events so it can be unit-tested without a zip. */
export function extractTraceFacts(
  input: { test: Json[]; pages: Json[]; network: Json[]; resource: (sha1: string) => string | undefined },
  siteHost: string,
  redactor: Redactor,
): TraceFacts {
  const failedAfter = input.test.find((e) => e.type === 'after' && e.error);
  const failedBefore = failedAfter ? input.test.find((e) => e.type === 'before' && e.callId === failedAfter.callId) : undefined;
  const failureEnd: number | null = typeof failedAfter?.endTime === 'number' ? failedAfter.endTime : null;

  const actionEvents = [...input.test, ...input.pages]
    .filter((e) => e.type === 'before' && e.class !== 'Test' && typeof e.startTime === 'number')
    // Playwright-internal bookkeeping calls carry no information for RCA.
    .filter((e) => !String(e.method).startsWith('__') && e.method !== 'setNetworkInterceptionPatterns')
    .filter((e) => failureEnd === null || e.startTime <= failureEnd)
    .sort((a, b) => a.startTime - b.startTime)
    .slice(-8);
  const lastActions = actionEvents.map((e) => {
    const p = (e.params ?? {}) as Json;
    const target = (p.selector as string | undefined) ?? (p.url as string | undefined) ?? (p.expression as string | undefined);
    // Only selectors, URLs and matcher names are kept: typed values and form data are deliberately dropped.
    return { call: `${e.class}.${e.method}`, target: target ? redactor.text(truncate(String(target).split('?')[0] ?? '', 160)) : undefined };
  });

  const network: NetworkEvent[] = [];
  for (const entry of input.network) {
    const s = entry.snapshot as Json | undefined;
    if (!s) continue;
    const url = String(s.request?.url ?? '');
    const { host, path } = hostAndPath(url);
    if (AD_HOSTS.test(host)) continue;
    const status = Number(s.response?.status ?? 0);
    const sameOrigin = host === siteHost;
    const type = String(s._resourceType ?? '');
    // Status -1 on fonts and static assets is an aborted or blocked load, not a server answer (assumptions-log V-39).
    if (status <= 0 && (STANDING_HOSTS.test(host) || ASSET_TYPES.has(type) || path.startsWith('/get_product_picture/') || path.startsWith('/static/'))) continue;
    const isFailure = status >= 400 || status <= 0;
    const isInteresting = sameOrigin && !ASSET_TYPES.has(type) && !path.startsWith('/cdn-cgi/');
    if (!isFailure && !isInteresting) continue;
    if (!sameOrigin && !isFailure) continue;
    const time = typeof s._monotonicTime === 'number' ? s._monotonicTime : null;
    // A response made by the test's own interception carries this header (see tests/fault-injection). Only a short label is kept.
    const marker = (s.response?.headers as Array<{ name?: string; value?: string }> | undefined)?.find((h) => String(h.name).toLowerCase() === 'x-fault-injection')?.value;
    const injectedMarker = marker ? redactor.text(truncate(String(marker), 40)) : undefined;
    let bodyExcerpt: string | undefined;
    if (status >= 400) {
      const content = s.response?.content as Json | undefined;
      const text = content?._sha1 ? input.resource(String(content._sha1)) : typeof content?.text === 'string' ? content.text : undefined;
      if (text) bodyExcerpt = redactor.text(truncate(text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), 120));
    }
    network.push({
      method: String(s.request?.method ?? 'GET'),
      target: sameOrigin ? path : `${host}${path}`,
      sameOrigin,
      status,
      resourceType: type || undefined,
      beforeFailure: failureEnd === null || time === null ? true : time <= failureEnd,
      bodyExcerpt,
      injectedMarker,
    });
  }

  const consoleErrors: Array<{ level: string; text: string }> = [];
  for (const e of input.pages) {
    if (e.type !== 'console' || !['error', 'warning'].includes(String(e.messageType))) continue;
    const text = String(e.text ?? '');
    const where = String(e.location?.url ?? '');
    if (AD_HOSTS.test(where) || AD_HOSTS.test(text) || STANDING_NOISE.test(text)) continue;
    consoleErrors.push({ level: String(e.messageType), text: redactor.text(truncate(text, 200)) });
    if (consoleErrors.length >= 10) break;
  }

  return {
    failingCall: failedBefore ? `${failedBefore.class}.${failedBefore.method}${failedBefore.title ? ` (${failedBefore.title})` : ''}` : null,
    failureEnd,
    wallTime: typeof input.test.find((e) => e.type === 'context-options')?.wallTime === 'number' ? (input.test.find((e) => e.type === 'context-options')?.wallTime as number) : null,
    lastActions,
    network: network.slice(-40),
    consoleErrors,
  };
}

export function readTraceFacts(tracePath: string, siteHost: string, redactor: Redactor = createRedactor()): TraceFacts {
  const zip = readZipEntries(tracePath);
  const load = (name: string): Buffer | undefined => zip.get(name)?.();
  const names = [...zip.keys()];
  const pageTraces = names.filter((n) => /^\d+-trace\.trace$/.test(n));
  const networkFiles = names.filter((n) => /\.network$/.test(n));
  return extractTraceFacts(
    {
      test: jsonLines(load('test.trace') ?? Buffer.alloc(0)),
      pages: pageTraces.flatMap((n) => jsonLines(load(n) ?? Buffer.alloc(0))),
      network: networkFiles.flatMap((n) => jsonLines(load(n) ?? Buffer.alloc(0))),
      resource: (sha1) => load(`resources/${sha1}`)?.toString('utf8'),
    },
    siteHost,
    redactor,
  );
}
