import type { AccountPayload } from '../api/client';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * What getUserDetailByEmail returns for an account (field renames observed 2026-11-20, assumptions-log V-35).
 * `via: 'ui'` expects the birth month as the form submits it (the month number); the API stores the text it is given (V-43).
 */
export function expectedUserDetail(account: AccountPayload, via: 'api' | 'ui' = 'api') {
  return {
    name: account.name,
    email: account.email,
    title: account.title,
    birth_day: account.birth_date,
    birth_month: via === 'ui' ? String(MONTHS.indexOf(account.birth_month) + 1) : account.birth_month,
    birth_year: account.birth_year,
    first_name: account.firstname,
    last_name: account.lastname,
    company: account.company,
    address1: account.address1,
    address2: account.address2,
    country: account.country,
    state: account.state,
    city: account.city,
    zipcode: account.zipcode,
  };
}

/** The address block as the checkout page renders it (observed 2026-11-24, assumptions-log V-47). */
export function expectedAddressBlock(account: AccountPayload) {
  return {
    fullName: `${account.title}. ${account.firstname} ${account.lastname}`,
    company: account.company,
    address1: account.address1,
    address2: account.address2,
    cityStateZip: `${account.city} ${account.state} ${account.zipcode}`,
    country: account.country,
    phone: account.mobile_number,
  };
}

const PRODUCT_TERM_FIELDS = (p: { name: string; category: { category: string } }) => [p.name, p.category.category];

/** Search oracle observed 2026-11-20 (V-42): a product matches when the term is in its name or category, case-insensitive. */
export function matchesSearchTerm(product: { name: string; category: { category: string } }, term: string): boolean {
  const t = term.toLowerCase();
  return PRODUCT_TERM_FIELDS(product).some((field) => field.toLowerCase().includes(t));
}

/** Formats a number the way the site shows prices. */
export const rs = (amount: number): string => `Rs. ${amount}`;
