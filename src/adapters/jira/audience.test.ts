import { describe, expect, it } from 'vitest';
import type { Route } from '@forge/api';
import type { JiraRequester } from './client';
import { createIssueAudience, toReaders } from './audience';

describe('toReaders', () => {
  it('keeps active Atlassian accounts only, once each', () => {
    expect(
      toReaders([
        { accountId: 'a', accountType: 'atlassian', active: true },
        { accountId: 'a', accountType: 'atlassian', active: true },
        { accountId: 'b', accountType: 'atlassian' },
        { accountId: 'bot', accountType: 'app', active: true },
        { accountId: 'cust', accountType: 'customer', active: true },
        { accountId: 'gone', accountType: 'atlassian', active: false },
        { accountType: 'atlassian' },
        null,
      ]),
    ).toEqual(['a', 'b']);
  });
  it('reads anything else as nobody', () => {
    expect(toReaders({ values: [] })).toEqual([]);
  });
});

describe('createIssueAudience', () => {
  const requester = (answer: unknown, seen: string[]): JiraRequester => ({
    async json<T>(path: Route) {
      seen.push((path as unknown as { value: string }).value);
      return answer as T;
    },
    async send() {},
  });

  it('asks Jira who can browse the issue', async () => {
    const seen: string[] = [];
    const out = await createIssueAudience(
      requester([{ accountId: 'a', accountType: 'atlassian', active: true }], seen),
    ).readers('PAY-8');
    expect(out).toEqual(['a']);
    expect(seen[0]).toContain('/rest/api/3/user/viewissue/search?issueKey=PAY-8');
  });

  it('reads the site URL without a trailing slash, and fails without one', async () => {
    const seen: string[] = [];
    expect(
      await createIssueAudience(requester({ baseUrl: 'https://x.atlassian.net/' }, seen)).siteUrl(),
    ).toBe('https://x.atlassian.net');
    await expect(createIssueAudience(requester({}, seen)).siteUrl()).rejects.toThrow();
  });
});
