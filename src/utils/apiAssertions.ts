import { expect } from '@playwright/test';
import type { ApiResponse } from '../api/client';
import type { MessageBody } from '../api/schemas';

/** Parses "Rs. 500" into 500. */
export function parsePrice(price: string): number {
  const match = /^Rs\. (\d+)$/.exec(price.trim());
  if (!match) throw new Error(`Unexpected price format: "${price}"`);
  return Number(match[1]);
}

/**
 * The site returns HTTP 200 for documented cases and puts the real status in the body,
 * so both layers are asserted.
 */
export function expectBusinessResponse(
  response: ApiResponse<MessageBody>,
  expected: { responseCode: number; message: string },
): void {
  expect(response.httpStatus, 'transport status').toBe(200);
  expect(response.body.responseCode, 'body responseCode').toBe(expected.responseCode);
  expect(response.body.message, 'body message').toBe(expected.message);
}
