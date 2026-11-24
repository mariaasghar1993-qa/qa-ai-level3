import { test, type APIRequestContext } from '@playwright/test';
import type { ZodType } from 'zod';
import {
  brandsBodySchema,
  messageSchema,
  productsBodySchema,
  userDetailBodySchema,
  type BrandsBody,
  type MessageBody,
  type ProductsBody,
  type UserDetailBody,
} from './schemas';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export interface ApiResponse<T> {
  httpStatus: number;
  body: T;
  rawText: string;
}

// Fields sent to createAccount / updateAccount (names as documented on /api_list).
export interface AccountPayload {
  name: string;
  email: string;
  password: string;
  title: string;
  birth_date: string;
  birth_month: string;
  birth_year: string;
  firstname: string;
  lastname: string;
  company: string;
  address1: string;
  address2: string;
  country: string;
  zipcode: string;
  state: string;
  city: string;
  mobile_number: string;
}

export class SchemaMismatchError extends Error {
  constructor(path: string, httpStatus: number, detail: string, rawText: string) {
    super(`Response from ${path} (HTTP ${httpStatus}) did not match the expected schema: ${detail}\nBody (first 300 chars): ${rawText.slice(0, 300)}`);
    this.name = 'SchemaMismatchError';
  }
}

export class AutomationExerciseApi {
  constructor(private readonly request: APIRequestContext) {}

  /**
   * Sends a request and validates the JSON body against `schema`. The site labels JSON as text/html, so the body is parsed manually.
   * `retryOn503` retries only the site's "heavy load (queue full)" response (observed 2026-11-20, assumptions-log V-40),
   * with backoff. Each retry is recorded as a test annotation so it stays visible in reports. Use it for reads and idempotent calls only.
   */
  async call<T>(
    method: HttpMethod,
    path: string,
    schema: ZodType<T>,
    options: { form?: Record<string, string>; params?: Record<string, string>; retryOn503?: number } = {},
  ): Promise<ApiResponse<T>> {
    const maxRetries = options.retryOn503 ?? 0;
    for (let attempt = 0; ; attempt++) {
      const response = await this.request.fetch(`/api${path}`, {
        method,
        form: options.form,
        params: options.params,
      });
      const httpStatus = response.status();
      if (httpStatus === 503 && attempt < maxRetries) {
        recordRetry(`${method} ${path}`, attempt + 1);
        await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
        continue;
      }
      const rawText = await response.text();
      let json: unknown;
      try {
        json = JSON.parse(rawText);
      } catch {
        throw new SchemaMismatchError(path, httpStatus, 'body is not valid JSON', rawText);
      }
      const parsed = schema.safeParse(json);
      if (!parsed.success) {
        throw new SchemaMismatchError(path, httpStatus, parsed.error.message, rawText);
      }
      return { httpStatus, body: parsed.data, rawText };
    }
  }

  getProducts(): Promise<ApiResponse<ProductsBody>> {
    return this.call('GET', '/productsList', productsBodySchema, { retryOn503: 2 });
  }

  getBrands(): Promise<ApiResponse<BrandsBody>> {
    return this.call('GET', '/brandsList', brandsBodySchema, { retryOn503: 2 });
  }

  searchProducts(term: string): Promise<ApiResponse<ProductsBody>> {
    return this.call('POST', '/searchProduct', productsBodySchema, { form: { search_product: term }, retryOn503: 2 });
  }

  /** Search without the required parameter (documented API 6). */
  searchProductsWithoutTerm(): Promise<ApiResponse<MessageBody>> {
    return this.call('POST', '/searchProduct', messageSchema, { retryOn503: 2 });
  }

  verifyLogin(credentials: { email?: string; password?: string }): Promise<ApiResponse<MessageBody>> {
    const form: Record<string, string> = {};
    if (credentials.email !== undefined) form.email = credentials.email;
    if (credentials.password !== undefined) form.password = credentials.password;
    return this.call('POST', '/verifyLogin', messageSchema, { form, retryOn503: 2 });
  }

  /** Calls an endpoint with a method the site documents as unsupported (APIs 2, 4, 9). */
  callUnsupportedMethod(method: HttpMethod, path: '/productsList' | '/brandsList' | '/verifyLogin'): Promise<ApiResponse<MessageBody>> {
    return this.call(method, path, messageSchema, { retryOn503: 2 });
  }

  // Creation is not retried: a retried create could be ambiguous (the first attempt may have been processed).
  createAccount(payload: AccountPayload): Promise<ApiResponse<MessageBody>> {
    return this.call('POST', '/createAccount', messageSchema, { form: { ...payload } });
  }

  updateAccount(payload: AccountPayload): Promise<ApiResponse<MessageBody>> {
    return this.call('PUT', '/updateAccount', messageSchema, { form: { ...payload }, retryOn503: 2 });
  }

  /** Delete is idempotent (a second delete answers 404 "Account not found!"), so it is retried more persistently. */
  deleteAccount(credentials: { email: string; password: string }): Promise<ApiResponse<MessageBody>> {
    return this.call('DELETE', '/deleteAccount', messageSchema, { form: credentials, retryOn503: 3 });
  }

  getUserDetail(email: string): Promise<ApiResponse<UserDetailBody>> {
    return this.call('GET', '/getUserDetailByEmail', userDetailBodySchema, { params: { email }, retryOn503: 2 });
  }

  /** Read of an unknown email returns a message body instead of a user. */
  getUserDetailMessage(email: string): Promise<ApiResponse<MessageBody>> {
    return this.call('GET', '/getUserDetailByEmail', messageSchema, { params: { email }, retryOn503: 2 });
  }
}

function recordRetry(request: string, attempt: number): void {
  try {
    test.info().annotations.push({ type: 'site-503-retry', description: `${request} retry #${attempt}` });
  } catch {
    // Not running inside a test (for example a script); nothing to annotate.
  }
}
