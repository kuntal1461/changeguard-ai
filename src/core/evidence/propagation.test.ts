import { describe, expect, it } from 'vitest';
import type { Evidence, Version } from '../types';
import { epicChangeFrom, isEpic, markPossiblyStale } from './propagation';

const ev = (over: Partial<Evidence> = {}): Evidence => ({
  id: 'e1',
  kind: 'qa',
  by: 'qa-user',
  at: '2026-12-15T10:00:00Z',
  version: 2,
  codeBaseline: { shas: [], prs: [] },
  source: 'button',
  state: 'valid',
  ...over,
});

const version = (v: number, material: boolean, capturedAt = '2026-12-15T12:00:00Z'): Version => ({
  v,
  hash: `h${v}`,
  capturedAt,
  by: 'po',
  coalescedSaves: 1,
  diffFromPrevious: [{ field: 'description', class: material ? 'material' : 'editorial' }],
});

const change = { parentKey: 'PAY-1', version: 3, at: '2026-12-15T12:00:00Z' };

describe('isEpic', () => {
  it('matches the Epic issue type, any case', () => {
    expect(isEpic('Epic')).toBe(true);
    expect(isEpic('epic')).toBe(true);
    expect(isEpic('Story')).toBe(false);
  });
});

describe('epicChangeFrom', () => {
  it('gives the change when the newest version is material', () => {
    expect(epicChangeFrom('PAY-1', [version(2, false), version(3, true)])).toEqual(change);
  });
  it('is null for an editorial change or a first version', () => {
    expect(epicChangeFrom('PAY-1', [version(2, true), version(3, false)])).toBeNull();
    expect(epicChangeFrom('PAY-1', [{ ...version(1, false), diffFromPrevious: [] }])).toBeNull();
    expect(epicChangeFrom('PAY-1', [])).toBeNull();
  });
});

describe('markPossiblyStale (FR-16)', () => {
  it('marks a valid sign-off given before the epic change as possibly stale', () => {
    const { evidence, marked } = markPossiblyStale([ev()], change);
    expect(evidence[0]).toMatchObject({
      state: 'possibly-stale',
      staleCause: 'requirement',
      staleSince: { at: change.at },
    });
    expect(marked.map((e) => e.id)).toEqual(['e1']);
  });

  it('leaves sign-offs given after the change, stale ones and superseded ones alone', () => {
    const list = [
      ev({ id: 'later', at: '2026-12-15T13:00:00Z' }),
      ev({ id: 'stale', state: 'stale', staleCause: 'code' }),
      ev({ id: 'old', state: 'superseded' }),
    ];
    const { evidence, marked } = markPossiblyStale(list, change);
    expect(marked).toEqual([]);
    expect(evidence).toEqual(list);
  });

  it('is idempotent: running it twice changes nothing the second time', () => {
    const once = markPossiblyStale([ev()], change);
    const twice = markPossiblyStale(once.evidence, change);
    expect(twice.marked).toEqual([]);
    expect(twice.evidence).toEqual(once.evidence);
  });

  it('does not undo a "not material" decision made after the change', () => {
    const dismissed = ev({
      dismissal: {
        by: 'qa-user',
        at: '2026-12-15T12:30:00Z',
        reason: 'Epic wording only',
        version: 2,
        prior: { state: 'possibly-stale', staleCause: 'requirement' },
      },
    });
    expect(markPossiblyStale([dismissed], change).marked).toEqual([]);
    // …but a later epic change marks it again.
    const later = { ...change, version: 4, at: '2026-12-15T14:00:00Z' };
    expect(markPossiblyStale([dismissed], later).marked).toHaveLength(1);
  });
});
