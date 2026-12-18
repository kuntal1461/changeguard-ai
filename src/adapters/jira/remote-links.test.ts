import { describe, expect, it } from 'vitest';
import { pageGlobalId, remoteLinkBody, toDesignContext, toRemoteLinks } from './remote-links';

describe('remoteLinkBody', () => {
  it('sends a stable global id so a repeated confirm updates the same link', () => {
    expect(
      remoteLinkBody({
        globalId: 'changeguard:commit:w/r:abc',
        url: 'https://bitbucket.org/w/r/commits/abc',
        title: 'Commit abc1234',
        summary: 'Fix rounding',
      }),
    ).toEqual({
      globalId: 'changeguard:commit:w/r:abc',
      application: { type: 'com.changeguard.code', name: 'ChangeGuard' },
      object: {
        url: 'https://bitbucket.org/w/r/commits/abc',
        title: 'Commit abc1234',
        summary: 'Fix rounding',
      },
    });
  });
});

describe('design links', () => {
  it('reads Jira remote links', () => {
    expect(
      toRemoteLinks([
        {
          id: 10,
          globalId: 'appId=a&pageId=42',
          application: { type: 'com.atlassian.confluence' },
          object: { url: 'https://x/wiki/pages/42', title: 'Limits' },
        },
      ]),
    ).toEqual([
      {
        id: '10',
        globalId: 'appId=a&pageId=42',
        url: 'https://x/wiki/pages/42',
        title: 'Limits',
        applicationType: 'com.atlassian.confluence',
      },
    ]);
    expect(pageGlobalId('42')).toBe('changeguard:confluence-page:42');
  });

  it('reads summary, components and the epic', () => {
    expect(
      toDesignContext({
        fields: {
          summary: 'UPI limit',
          components: [{ name: 'Payments' }, {}],
          parent: { key: 'PAY-1', fields: { summary: 'Checkout' } },
        },
      }),
    ).toEqual({
      summary: 'UPI limit',
      components: ['Payments'],
      epic: { key: 'PAY-1', summary: 'Checkout' },
    });
    expect(toDesignContext({})).toEqual({ summary: '', components: [] });
  });
});
