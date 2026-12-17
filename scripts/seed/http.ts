/** Thin JSON client over Node's built-in fetch, with retries on rate limits. Never logs credentials. */

export class HttpError extends Error {
  readonly status: number;

  constructor(method: string, path: string, status: number, body: string) {
    super(`${method} ${path} → HTTP ${status}: ${body.slice(0, 500)}`);
    this.status = status;
  }
}

export interface RequestOptions {
  json?: unknown;
  form?: FormData;
  /** Statuses that are not errors (besides 2xx), e.g. [404] for lookups. */
  allow?: number[];
}

export interface Response<T = unknown> {
  status: number;
  body: T;
  headers: Headers;
}

// Callers name the JSON shape they expect; `any` keeps lookups without a shape short.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Http = <T = any>(
  method: string,
  path: string,
  opts?: RequestOptions,
) => Promise<Response<T>>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createHttp(baseUrl: string, authorization: string): Http {
  return async (method, path, opts = {}) => {
    const headers: Record<string, string> = {
      Authorization: authorization,
      Accept: 'application/json',
    };
    let body: string | FormData | undefined;
    if (opts.form) body = opts.form;
    else if (opts.json !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.json);
    }
    for (let attempt = 1; ; attempt++) {
      const res = await fetch(`${baseUrl}${path}`, { method, headers, ...(body ? { body } : {}) });
      if ((res.status === 429 || res.status === 503) && attempt < 6) {
        const retryAfter = Number(res.headers.get('retry-after'));
        await sleep(
          Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2 ** attempt * 500,
        );
        continue;
      }
      const text = await res.text();
      if (!res.ok && !opts.allow?.includes(res.status))
        throw new HttpError(method, path, res.status, text);
      let parsed: unknown = text;
      try {
        parsed = text ? JSON.parse(text) : undefined;
      } catch {
        // not JSON: keep the text
      }
      return { status: res.status, body: parsed as never, headers: res.headers };
    }
  };
}
