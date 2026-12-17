import { describe, expect, it } from 'vitest';
import type { Evidence, EvidenceKind } from '../types';
import type { DesignDoc } from './design-docs';
import { designChangesAfter, designDriftFor, designDriftReason } from './design-drift';

const ev = (kind: EvidenceKind, extra: Partial<Evidence> = {}): Evidence => ({
  id: kind,
  kind,
  by: 'someone',
  at: '2026-12-16T10:00:00Z',
  version: 1,
  codeBaseline: { shas: [], prs: [] },
  source: 'button',
  state: 'valid',
  ...extra,
});

const page = (versions: Array<[number, string]>): DesignDoc => ({
  ref: '42',
  kind: 'page',
  title: 'Limits design',
  base: 'https://x.atlassian.net/wiki',
  versions: versions.map(([version, at]) => ({ version, at })),
});

const edited = page([
  [3, '2026-12-16T09:00:00Z'],
  [4, '2026-12-16T12:00:00Z'],
]);

describe('designChangesAfter', () => {
  it('lists a page edited after the sign-off with the compare link', () => {
    expect(designChangesAfter(ev('qa'), [edited])).toEqual([
      {
        doc: edited,
        from: 3,
        to: 4,
        at: '2026-12-16T12:00:00Z',
        compareUrl:
          'https://x.atlassian.net/wiki/pages/diffpagesbyversion.action?pageId=42&selectedPageVersions=3&selectedPageVersions=4',
      },
    ]);
  });

  it('is empty when the page did not change after the sign-off or its dismissal', () => {
    expect(designChangesAfter(ev('qa'), [page([[3, '2026-12-16T09:00:00Z']])])).toEqual([]);
    const dismissed = ev('qa', {
      dismissal: {
        by: 'x',
        at: '2026-12-16T13:00:00Z',
        reason: 'typo',
        version: 1,
        prior: { state: 'possibly-stale', staleCause: 'design' },
      },
    });
    expect(designChangesAfter(dismissed, [edited])).toEqual([]);
  });

  it('counts a repo design file touched by a commit after the sign-off', () => {
    const file: DesignDoc = {
      ref: 'file:design/flow.puml',
      kind: 'file',
      title: 'design/flow.puml',
      versions: [{ version: 1, at: '2026-12-16T11:00:00Z', sha: 'abc1234' }],
    };
    expect(designChangesAfter(ev('design-review'), [file])).toMatchObject([
      { to: 1, at: '2026-12-16T11:00:00Z' },
    ]);
  });
});

describe('designDriftFor', () => {
  it('makes QA, PR and development sign-offs possibly stale', () => {
    for (const kind of ['qa', 'pr', 'dev-start'] as const)
      expect(designDriftFor(ev(kind), [edited])).toEqual({
        at: '2026-12-16T12:00:00Z',
        drift: {
          cause: 'design',
          material: true,
          possibly: true,
          since: { at: '2026-12-16T12:00:00Z' },
        },
      });
  });

  it('makes the design review stale', () => {
    expect(designDriftFor(ev('design-review'), [edited])?.drift).toEqual({
      cause: 'design',
      material: true,
      since: { at: '2026-12-16T12:00:00Z' },
    });
  });

  it('leaves product and UAT alone', () => {
    expect(designDriftFor(ev('product'), [edited])).toBeNull();
    expect(designDriftFor(ev('uat'), [edited])).toBeNull();
  });
});

describe('designDriftReason', () => {
  it('words both directions', () => {
    const amber = ev('qa', { state: 'possibly-stale', staleCause: 'design' });
    const review = ev('design-review', { state: 'stale', staleCause: 'requirement' });
    expect(designDriftReason([amber, review], [edited], 2)).toBe(
      '"Limits design" changed (v3 → v4) after QA sign-off; The story changed after design review (v1 → v2); update the design',
    );
  });

  it('is undefined when nothing drifted', () => {
    expect(designDriftReason([ev('qa')], [edited], 1)).toBeUndefined();
  });
});
