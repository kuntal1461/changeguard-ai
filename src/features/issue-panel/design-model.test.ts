import { describe, expect, it } from 'vitest';
import type { DesignDoc } from '../../core/design/design-docs';
import type { Evidence } from '../../core/types';
import { designCardView, suggestionRows } from './design-model';

const qa: Evidence = {
  id: 'e1',
  kind: 'qa',
  by: 'qa',
  at: '2026-12-16T10:00:00Z',
  version: 1,
  codeBaseline: { shas: [], prs: [] },
  source: 'button',
  state: 'possibly-stale',
  staleCause: 'design',
};

const page: DesignDoc = {
  ref: '42',
  kind: 'page',
  title: 'Limits design',
  url: 'https://x.atlassian.net/wiki/spaces/PAY/pages/42',
  base: 'https://x.atlassian.net/wiki',
  versions: [
    { version: 3, at: '2026-12-16T09:00:00Z' },
    { version: 4, at: '2026-12-16T12:00:00Z' },
  ],
};

describe('designCardView', () => {
  it('shows each doc with its version and what changed after a sign-off', () => {
    const file: DesignDoc = {
      ref: 'file:design/a.puml',
      kind: 'file',
      title: 'design/a.puml',
      versions: [{ version: 1, at: '2026-12-16T08:00:00Z', sha: 'abcdef123456' }],
    };
    expect(designCardView([page, file], [qa])).toEqual({
      canSuggest: false,
      rows: [
        {
          ref: '42',
          title: 'Limits design',
          version: 'page v4',
          url: 'https://x.atlassian.net/wiki/spaces/PAY/pages/42',
          changed: {
            text: 'Changed after the QA sign-off (v3 → v4)',
            compareUrl:
              'https://x.atlassian.net/wiki/pages/diffpagesbyversion.action?pageId=42&selectedPageVersions=3&selectedPageVersions=4',
          },
        },
        { ref: 'file:design/a.puml', title: 'design/a.puml', version: '1 change, last in abcdef1' },
      ],
    });
  });

  it('offers suggestions only when no page is linked', () => {
    expect(designCardView([], []).canSuggest).toBe(true);
  });

  it('words why a page was suggested', () => {
    expect(
      suggestionRows([
        {
          pageId: '1',
          title: 'Limits design',
          score: 4,
          why: { designTitle: true, words: ['limit'], components: [] },
        },
        {
          pageId: '2',
          title: 'X',
          score: 0,
          why: { designTitle: false, words: [], components: [] },
        },
      ]).map((r) => r.why),
    ).toEqual(['design page · title mentions limit', 'mentions this issue or its epic']);
  });
});
