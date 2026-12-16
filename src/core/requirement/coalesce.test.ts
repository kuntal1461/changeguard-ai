import { describe, expect, it } from 'vitest';
import { addVersion, shouldCoalesce } from './coalesce';
import type { Evidence, Version } from '../types';

const W = 10;
const v = (
  n: number,
  at: string,
  by = 'ed-1',
  hash = `h${n}`,
  extra: Partial<Version> = {},
): Version => ({
  v: n,
  hash,
  capturedAt: at,
  by,
  coalescedSaves: 1,
  diffFromPrevious: [],
  ...extra,
});
const evidenceOn = (version: number): Evidence => ({
  id: 'e1',
  kind: 'qa',
  by: 'qa-1',
  at: '2026-12-15T10:05:00Z',
  version,
  codeBaseline: { shas: [], prs: [] },
  source: 'status:QA Approved',
  state: 'valid',
});

const prev = v(2, '2026-12-15T10:00:00Z');

describe('shouldCoalesce', () => {
  it('merges a save by the same editor 9 minutes later', () => {
    expect(shouldCoalesce(prev, { by: 'ed-1', at: '2026-12-15T10:09:00Z' }, [], W)).toBe(true);
  });
  it('does not merge at 11 minutes', () => {
    expect(shouldCoalesce(prev, { by: 'ed-1', at: '2026-12-15T10:11:00Z' }, [], W)).toBe(false);
  });
  it('does not merge at exactly 10 minutes ("less than 10")', () => {
    expect(shouldCoalesce(prev, { by: 'ed-1', at: '2026-12-15T10:10:00Z' }, [], W)).toBe(false);
  });
  it('does not merge a different editor', () => {
    expect(shouldCoalesce(prev, { by: 'ed-2', at: '2026-12-15T10:01:00Z' }, [], W)).toBe(false);
  });
  it('does not merge into a version that has evidence', () => {
    expect(
      shouldCoalesce(prev, { by: 'ed-1', at: '2026-12-15T10:01:00Z' }, [evidenceOn(2)], W),
    ).toBe(false);
  });
  it('ignores evidence on other versions', () => {
    expect(
      shouldCoalesce(prev, { by: 'ed-1', at: '2026-12-15T10:01:00Z' }, [evidenceOn(1)], W),
    ).toBe(true);
  });
  it('never merges into nothing, or when the clock goes backwards', () => {
    expect(shouldCoalesce(undefined, { by: 'ed-1', at: '2026-12-15T10:01:00Z' }, [], W)).toBe(
      false,
    );
    expect(shouldCoalesce(prev, { by: 'ed-1', at: '2026-12-15T09:59:00Z' }, [], W)).toBe(false);
  });
});

describe('addVersion', () => {
  const v1 = v(1, '2026-12-14T09:00:00Z', 'ed-0');

  it('appends when it should not coalesce', () => {
    const next = v(3, '2026-12-15T10:30:00Z');
    expect(addVersion([v1, prev], next, [], W).map((x) => x.v)).toEqual([1, 2, 3]);
  });

  it('replaces the previous version, keeps its number and reason, and counts the save', () => {
    const withReason = { ...prev, reason: 'Compliance asked', coalescedSaves: 2 };
    const next = v(3, '2026-12-15T10:05:00Z', 'ed-1', 'h3-new');
    const out = addVersion([v1, withReason], next, [], W);
    expect(out).toHaveLength(2);
    expect(out[1]).toMatchObject({
      v: 2,
      hash: 'h3-new',
      capturedAt: '2026-12-15T10:05:00Z',
      reason: 'Compliance asked',
      coalescedSaves: 3,
    });
  });

  it('drops the previous version when the editor undoes their change back to the version before', () => {
    const undo = v(3, '2026-12-15T10:05:00Z', 'ed-1', v1.hash);
    expect(addVersion([v1, prev], undo, [], W)).toEqual([v1]);
  });

  it('does not mutate its input', () => {
    const list = [v1, prev];
    addVersion(list, v(3, '2026-12-15T10:05:00Z'), [], W);
    expect(list).toHaveLength(2);
    expect(list[1]).toBe(prev);
  });

  it('never merges saves by an unknown editor, or when merging is turned off', () => {
    const anon = { ...prev, by: 'unknown' };
    expect(
      addVersion([v1, anon], { ...v(3, '2026-12-15T10:05:00Z'), by: 'unknown' }, [], W),
    ).toHaveLength(3);
    expect(addVersion([v1, prev], v(3, '2026-12-15T10:05:00Z'), [], W, false)).toHaveLength(3);
  });
});
