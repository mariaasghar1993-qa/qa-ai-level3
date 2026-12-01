import { deflateRawSync } from 'node:zlib';
import type { Failure } from '../../tools/rca/schema';

/** Builds a failure record with sensible defaults; tests override only what they care about. */
export function makeFailure(overrides: Partial<Failure> = {}): Failure {
  return {
    id: 't-test0001',
    scenarioId: 'AE-11',
    risk: 'P0',
    title: '[AE-11][P0] synthetic failure',
    file: 'tests/ui/cart.spec.ts',
    line: 10,
    project: 'ui',
    outcome: 'failed',
    attempts: 1,
    durationMs: 5000,
    error: { message: 'Error: expect(locator).toHaveText(expected) failed\n\nExpected: "Rs. 2000"\nReceived: "Rs. 1500"', location: 'tests/ui/cart.spec.ts:20' },
    failingStep: 'verify the cart',
    lastActions: [],
    annotations: [],
    network: [],
    consoleErrors: [],
    domExcerpt: null,
    artifacts: [
      { kind: 'trace', path: 'test-results/x/trace.zip', present: true },
      { kind: 'screenshot', path: 'test-results/x/test-failed-1.png', present: true },
    ],
    cleanup: [],
    codeChange: null,
    rerun: null,
    ...overrides,
  };
}

export const siteEvent = (status: number, target = '/add_to_cart/1', method = 'GET', extra: Partial<Failure['network'][number]> = {}): Failure['network'][number] => ({
  method,
  target,
  sameOrigin: true,
  status,
  resourceType: 'document',
  beforeFailure: true,
  ...extra,
});

/** Writes a minimal zip (stored or deflated entries) so the zip reader can be tested without a real Playwright trace. */
export function buildZip(files: Record<string, string>, deflate = false): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name);
    const raw = Buffer.from(content);
    const data = deflate ? deflateRawSync(raw) : raw;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(deflate ? 8 : 0, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, end]);
}
