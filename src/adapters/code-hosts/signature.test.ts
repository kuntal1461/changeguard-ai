import { describe, expect, it } from 'vitest';
import { header, sign, verifySignature } from './signature';
import { GITHUB_PUSH } from '../../../test/fixtures/webhooks/samples';

const SECRET = 'test-secret';
const body = JSON.stringify(GITHUB_PUSH); // contains "—", "₹" and "✓"

describe('verifySignature', () => {
  it('accepts a GitHub signature over a body with non-ASCII text', () => {
    expect(verifySignature(body, { 'X-Hub-Signature-256': [sign(body, SECRET)] }, SECRET)).toBe(
      true,
    );
  });
  it('accepts a Bitbucket signature header', () => {
    expect(verifySignature(body, { 'x-hub-signature': sign(body, SECRET) }, SECRET)).toBe(true);
  });
  it('rejects a missing, malformed or wrong signature, a changed body, and a missing secret', () => {
    expect(verifySignature(body, {}, SECRET)).toBe(false);
    expect(verifySignature(body, { 'x-hub-signature-256': ['md5=abc'] }, SECRET)).toBe(false);
    expect(verifySignature(body, { 'x-hub-signature-256': [sign(body, 'other')] }, SECRET)).toBe(
      false,
    );
    expect(
      verifySignature(body + ' ', { 'x-hub-signature-256': [sign(body, SECRET)] }, SECRET),
    ).toBe(false);
    expect(verifySignature(body, { 'x-hub-signature-256': [sign(body, SECRET)] }, undefined)).toBe(
      false,
    );
  });
});

describe('header', () => {
  it('reads headers case-insensitively from arrays or strings', () => {
    expect(header({ 'X-Event-Key': ['repo:push'] }, 'x-event-key')).toBe('repo:push');
    expect(header({ 'x-event-key': 'repo:push' }, 'X-EVENT-KEY')).toBe('repo:push');
    expect(header({}, 'x')).toBeUndefined();
  });
});
