import { randomBytes } from 'node:crypto';
import type { AccountPayload } from '../api/client';

export type AccountOverrides = Partial<AccountPayload>;

const suffix = () => randomBytes(4).toString('hex');

/**
 * Builds a unique, synthetic account. Uniqueness comes from run id, worker index and a random suffix,
 * so parallel workers never share a mutable account. All values are invented dummy data.
 */
export function buildAccount(workerIndex: number, overrides: AccountOverrides = {}): AccountPayload {
  const runId = (process.env.GITHUB_RUN_ID ?? 'local').replace(/\W/g, '');
  const id = `${runId}-w${workerIndex}-${suffix()}`;
  return {
    name: `QA User ${id}`,
    email: `qa.${id}@example.com`,
    password: `Dummy-${suffix()}-Pw1!`,
    title: 'Mr',
    birth_date: '15',
    birth_month: 'June',
    birth_year: '1990',
    firstname: 'Quality',
    lastname: `Tester${suffix()}`,
    company: 'QA Practice Co',
    address1: '12 Practice Street',
    address2: 'Suite 4',
    country: 'Canada',
    zipcode: '10001',
    state: 'Ontario',
    city: 'Toronto',
    mobile_number: '5550100123',
    ...overrides,
  };
}

/** Email that cannot belong to any account created by this suite. */
export function nonExistentEmail(): string {
  return `qa.missing.${suffix()}${suffix()}@example.com`;
}

/** Invented dummy payment values for the practice checkout. Not a real or well-known test card number. */
export const dummyPayment = {
  nameOnCard: 'QA Tester',
  cardNumber: '1234567890123456',
  cvc: '123',
  expiryMonth: '12',
  expiryYear: '2030',
} as const;
