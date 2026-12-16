/**
 * Webhook signatures (ADR-0002): HMAC-SHA256 of the raw body with the shared secret, sent as
 * "sha256=<hex>" in X-Hub-Signature-256 (GitHub) or X-Hub-Signature (Bitbucket Cloud).
 * Compared in constant time. The body is hashed as UTF-8, so non-ASCII text verifies.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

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
