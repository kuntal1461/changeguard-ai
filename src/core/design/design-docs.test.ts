import { describe, expect, it } from 'vitest';
import type { CodeEvent } from '../types';
import {
  compareUrl,
  designFileCommits,
  fileRef,
  mergeDesignDocs,
  pageIdFromLink,
  primaryDoc,
  versionAt,
  type DesignDoc,
} from './design-docs';

const PATTERNS = ['*.puml', '*.mmd', '*.drawio', 'docs/architecture/**'];

const ev = (sha: string, at: string, files?: string[]): CodeEvent => ({
  at,
  type: 'push',
  sha,
  ...(files ? { files } : {}),
  class: 'material',
  highRisk: false,
});

describe('pageIdFromLink', () => {
  it('reads Confluence page ids from global ids and URLs', () => {
    expect(pageIdFromLink({ globalId: 'appId=abc-123&pageId=98765' })).toBe('98765');
    expect(pageIdFromLink({ globalId: 'changeguard:confluence-page:42' })).toBe('42');
    expect(
      pageIdFromLink({ url: 'https://x.atlassian.net/wiki/spaces/PAY/pages/12345/Limits+design' }),
    ).toBe('12345');
    expect(
      pageIdFromLink({ url: 'https://x.atlassian.net/wiki/pages/viewpage.action?pageId=777' }),
    ).toBe('777');
  });

  it('ignores links that are not Confluence pages', () => {
    expect(pageIdFromLink({ url: 'https://github.com/acme/pay/pages/123' })).toBeUndefined();
    expect(pageIdFromLink({ url: 'https://x.atlassian.net/wiki/spaces/PAY/overview' })).toBe(
      undefined,
    );
  });
});

describe('designFileCommits', () => {
  it('keeps only design files, one entry per commit, oldest first', () => {
    const files = designFileCommits(
      [
        ev('bbbbbbb2', '2026-12-16T11:00:00Z', ['docs/architecture/limits.md', 'src/A.java']),
        ev('aaaaaaa1', '2026-12-16T10:00:00Z', ['design/flow.puml', 'docs/architecture/limits.md']),
        ev('ccccccc3', '2026-12-16T12:00:00Z', ['src/B.java']),
        ev('ddddddd4', '2026-12-16T13:00:00Z'),
      ],
      PATTERNS,
    );
    expect([...files.keys()].sort()).toEqual(['design/flow.puml', 'docs/architecture/limits.md']);
    expect(files.get('docs/architecture/limits.md')!.map((c) => c.sha)).toEqual([
      'aaaaaaa1',
      'bbbbbbb2',
    ]);
  });
});

describe('mergeDesignDocs', () => {
  const page = (version: number, at: string) => ({
    pageId: '42',
    title: 'Limits design',
    version,
    at,
    url: 'https://x.atlassian.net/wiki/spaces/PAY/pages/42',
    base: 'https://x.atlassian.net/wiki',
  });

  it('adds a page version only when the version number grows', () => {
    const first = mergeDesignDocs([], {
      linkedPageIds: ['42'],
      pages: [page(3, '2026-12-16T09:00:00Z')],
      files: new Map(),
    });
    expect(first.changed).toBe(true);
    expect(first.docs[0]!.versions).toEqual([{ version: 3, at: '2026-12-16T09:00:00Z' }]);

    const same = mergeDesignDocs(first.docs, {
      linkedPageIds: ['42'],
      pages: [page(3, '2026-12-16T09:00:00Z')],
      files: new Map(),
    });
    expect(same.changed).toBe(false);

    const next = mergeDesignDocs(first.docs, {
      linkedPageIds: ['42'],
      pages: [page(4, '2026-12-16T12:00:00Z')],
      files: new Map(),
    });
    expect(next.changed).toBe(true);
    expect(next.docs[0]!.versions.map((v) => v.version)).toEqual([3, 4]);
  });

  it('keeps stored pages when links or a page cannot be read, and drops unlinked pages', () => {
    const { docs } = mergeDesignDocs([], {
      linkedPageIds: ['42'],
      pages: [page(3, '2026-12-16T09:00:00Z')],
      files: new Map(),
    });
    expect(mergeDesignDocs(docs, { pages: [], files: new Map() }).docs).toEqual(docs);
    expect(
      mergeDesignDocs(docs, { linkedPageIds: ['42'], pages: [], files: new Map() }).docs,
    ).toEqual(docs);
    expect(mergeDesignDocs(docs, { linkedPageIds: [], pages: [], files: new Map() }).docs).toEqual(
      [],
    );
  });

  it('numbers repo file versions by commit and keeps them after events age out', () => {
    const files = new Map([
      ['design/flow.puml', [{ sha: 'aaaaaaa1', at: '2026-12-16T10:00:00Z' }]],
    ]);
    const one = mergeDesignDocs([], { linkedPageIds: [], pages: [], files });
    const two = mergeDesignDocs(one.docs, {
      linkedPageIds: [],
      pages: [],
      files: new Map([
        [
          'design/flow.puml',
          [
            { sha: 'aaaaaaa1', at: '2026-12-16T10:00:00Z' },
            { sha: 'bbbbbbb2', at: '2026-12-16T11:00:00Z' },
          ],
        ],
      ]),
    });
    expect(two.docs[0]).toMatchObject({ ref: fileRef('design/flow.puml'), kind: 'file' });
    expect(two.docs[0]!.versions.map((v) => [v.version, v.sha])).toEqual([
      [1, 'aaaaaaa1'],
      [2, 'bbbbbbb2'],
    ]);
    const later = mergeDesignDocs(two.docs, { linkedPageIds: [], pages: [], files: new Map() });
    expect(later.changed).toBe(false);
    expect(later.docs).toEqual(two.docs);
  });
});

describe('versionAt, compareUrl, primaryDoc', () => {
  const doc: DesignDoc = {
    ref: '42',
    kind: 'page',
    title: 'Limits design',
    base: 'https://x.atlassian.net/wiki/',
    versions: [
      { version: 3, at: '2026-12-16T09:00:00Z' },
      { version: 4, at: '2026-12-16T12:00:00Z' },
    ],
  };

  it('finds the version current at a time', () => {
    expect(versionAt(doc, '2026-12-16T10:00:00Z')?.version).toBe(3);
    expect(versionAt(doc, '2026-12-16T08:00:00Z')).toBeUndefined();
  });

  it('links Confluence version compare for pages only', () => {
    expect(compareUrl(doc, 3, 4)).toBe(
      'https://x.atlassian.net/wiki/pages/diffpagesbyversion.action?pageId=42&selectedPageVersions=3&selectedPageVersions=4',
    );
    expect(compareUrl({ ...doc, kind: 'file' }, 3, 4)).toBeUndefined();
    expect(compareUrl(doc, 4, 4)).toBeUndefined();
  });

  it('picks the most recently changed doc', () => {
    const file: DesignDoc = {
      ref: 'file:a.puml',
      kind: 'file',
      title: 'a.puml',
      versions: [{ version: 1, at: '2026-12-16T13:00:00Z', sha: 'abc1234' }],
    };
    expect(primaryDoc([doc, file])?.ref).toBe('file:a.puml');
    expect(primaryDoc([])).toBeUndefined();
  });
});
