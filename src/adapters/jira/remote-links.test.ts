import { describe, expect, it } from 'vitest';
import { pageGlobalId, toDesignContext, toRemoteLinks } from './remote-links';

describe('remote links', () => {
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
