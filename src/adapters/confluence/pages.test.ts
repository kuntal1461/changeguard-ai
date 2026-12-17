import { describe, expect, it } from 'vitest';
import { toObservedPage, toPageHits } from './pages';

describe('toObservedPage', () => {
  it('reads id, title, version, time and links from a v2 page', () => {
    expect(
      toObservedPage({
        id: '42',
        title: 'Limits design',
        version: { number: 4, createdAt: '2026-12-16T12:00:00.000Z', authorId: 'acc' },
        _links: { base: 'https://x.atlassian.net/wiki', webui: '/spaces/PAY/pages/42/Limits' },
      }),
    ).toEqual({
      pageId: '42',
      title: 'Limits design',
      version: 4,
      at: '2026-12-16T12:00:00.000Z',
      by: 'acc',
      base: 'https://x.atlassian.net/wiki',
      url: 'https://x.atlassian.net/wiki/spaces/PAY/pages/42/Limits',
    });
  });

  it('rejects a page without an id or a version', () => {
    expect(toObservedPage({ title: 'x', version: { number: 1 } })).toBeUndefined();
    expect(toObservedPage({ id: '1', title: 'x' })).toBeUndefined();
  });
});

describe('toPageHits', () => {
  it('keeps pages, strips highlight marks and builds absolute links', () => {
    expect(
      toPageHits({
        _links: { base: 'https://x.atlassian.net/wiki' },
        results: [
          {
            title: '@@@hl@@@Limits@@@endhl@@@ design',
            url: '/spaces/PAY/pages/42',
            content: { id: '42', type: 'page', title: '@@@hl@@@Limits@@@endhl@@@ design' },
            resultGlobalContainer: { title: 'Payments' },
          },
          { title: 'A blog', content: { id: '43', type: 'blogpost' } },
          { title: 'No id' },
        ],
      }),
    ).toEqual([
      {
        pageId: '42',
        title: 'Limits design',
        url: 'https://x.atlassian.net/wiki/spaces/PAY/pages/42',
        space: 'Payments',
      },
    ]);
  });
});
