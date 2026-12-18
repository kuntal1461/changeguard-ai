import { describe, expect, it } from 'vitest';
import {
  accountIdFrom,
  bandFrom,
  driftTypeFrom,
  fixVersionFrom,
  flagFrom,
  issueKeyFrom,
  projectKeyFrom,
  siteUrlFrom,
} from './inputs';

const onIssue = {
  context: {
    cloudId: 'c',
    moduleKey: 'get-change-impact',
    jira: {
      url: 'https://example.atlassian.net/browse/PAY-102',
      issueKey: 'PAY-102',
      projectKey: 'PAY',
    },
  },
};

describe('agent inputs', () => {
  it('reads and upper-cases the issue key, or falls back to the open issue', () => {
    expect(issueKeyFrom({ issueKey: ' pay-118 ' })).toEqual({ ok: true, value: 'PAY-118' });
    expect(issueKeyFrom(onIssue)).toEqual({ ok: true, value: 'PAY-102' });
    expect(issueKeyFrom({ issueKey: 'PAY-102 OR 1=1' }).ok).toBe(false);
    expect(issueKeyFrom({}).ok).toBe(false);
  });

  it('reads the project key, or the open issue project', () => {
    expect(projectKeyFrom({ projectKey: 'pay' })).toEqual({ ok: true, value: 'PAY' });
    expect(projectKeyFrom(onIssue)).toEqual({ ok: true, value: 'PAY' });
    expect(projectKeyFrom({ projectKey: 'PAY" OR' }).ok).toBe(false);
  });

  it('accepts bands and drift types in any case, rejects others', () => {
    expect(bandFrom({ band: 'critical' })).toEqual({ ok: true, value: 'Critical' });
    expect(bandFrom({})).toEqual({ ok: true, value: undefined });
    expect(bandFrom({ band: 'Severe' }).ok).toBe(false);
    expect(driftTypeFrom({ driftType: 'Code drift' })).toEqual({ ok: true, value: 'code' });
    expect(driftTypeFrom({ driftType: 'scope' }).ok).toBe(false);
    expect(fixVersionFrom({ fixVersion: '2.4' })).toEqual({ ok: true, value: '2.4' });
    expect(fixVersionFrom({ fixVersion: 'x'.repeat(120) }).ok).toBe(false);
  });

  it('reads flags sent as booleans or text, with a fallback', () => {
    expect(flagFrom({ confirmed: true }, 'confirmed', false)).toBe(true);
    expect(flagFrom({ confirmed: 'yes' }, 'confirmed', false)).toBe(true);
    expect(flagFrom({ confirmed: 'maybe' }, 'confirmed', false)).toBe(false);
    expect(flagFrom({}, 'notifyApprovers', true)).toBe(true);
  });

  it('takes the site address from the issue URL, and the user only from the context', () => {
    expect(siteUrlFrom(onIssue)).toBe('https://example.atlassian.net');
    expect(siteUrlFrom({ context: { jira: { url: 'not a url' } } })).toBeUndefined();
    expect(accountIdFrom({ accountId: 'abc' })).toBe('abc');
    expect(accountIdFrom({ principal: { accountId: 'abc' } })).toBe('abc');
    expect(accountIdFrom({})).toBeUndefined();
  });
});
