/**
 * Webhook signatures (ADR-0002): HMAC-SHA256 of the raw body with the shared secret, sent as
 * "sha256=<hex>" in X-Hub-Signature-256 (GitHub) or X-Hub-Signature (Bitbucket Cloud).
 * Compared in constant time. The body is hashed as UTF-8, so non-ASCII text verifies.
 * Fallback (ADR-0002, Dec 17): a `token` query parameter equal to a separate URL token, for hosts whose
 * signature cannot be verified behind the Forge web trigger (Bitbucket Cloud, seen live).
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export type Headers = Readonly<Record<string, readonly string[] | string | undefined>>;

/** First value of a header, case-insensitive. */
export function header(headers: Headers, name: string): string | undefined {
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  const value = key === undefined ? undefined : headers[key];
  return Array.isArray(value) ? value[0] : (value as string | undefined);
}

export function sign(body: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(body, 'utf8').digest('hex')}`;
}

export function verifySignature(
  body: string,
  headers: Headers,
  secret: string | undefined,
): boolean {
  if (!secret) return false;
  const given = header(headers, 'x-hub-signature-256') ?? header(headers, 'x-hub-signature');
  if (!given?.startsWith('sha256=')) return false;
  const expected = Buffer.from(sign(body, secret));
  const actual = Buffer.from(given.trim().toLowerCase());
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Constant-time string comparison; hashing first hides the expected length too. */
function sameText(a: string, b: string): boolean {
  const digest = (t: string) => createHash('sha256').update(t, 'utf8').digest();
  return timingSafeEqual(digest(a), digest(b));
}

export type QueryParameters = Readonly<Record<string, readonly string[] | string | undefined>>;

/** True when the URL carries `?token=<token>` (its own secret, not the signing secret). */
export function verifyToken(query: QueryParameters, expected: string | undefined): boolean {
  if (!expected) return false;
  const raw = query['token'];
  const token = Array.isArray(raw) ? raw[0] : (raw as string | undefined);
  return typeof token === 'string' && sameText(token, expected);
}

/** How a delivery proved it came from our code host, or `undefined` when it did not. */
export function authenticate(
  body: string,
  headers: Headers,
  query: QueryParameters,
  secrets: { signing?: string | undefined; urlToken?: string | undefined },
): 'signature' | 'token' | undefined {
  if (verifySignature(body, headers, secrets.signing)) return 'signature';
  if (verifyToken(query, secrets.urlToken)) return 'token';
  return undefined;
}
