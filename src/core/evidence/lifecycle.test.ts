import { describe, expect, it } from 'vitest';
import {
  addEvidence,
  applyDrift,
  coveredSince,
  coveredVersion,
  dismiss,
  LifecycleError,
  undoDismissal,
  undoEvidence,
} from './lifecycle';
import type { Evidence } from '../types';

const make = (
  id: string,
  kind: Evidence['kind'] = 'qa',
  extra: Partial<Evidence> = {},
): Evidence => ({
  id,
  kind,
  by: 'qa-1',
  at: '2026-12-14T16:05:00Z',
  version: 2,
  codeBaseline: { shas: ['a1b2c3'], prs: [] },
  source: 'status:QA Approved',
  state: 'valid',
  ...extra,
});

const reqDrift = {
  cause: 'requirement' as const,
  material: true,
  since: { version: 3, at: '2026-12-15T10:40:00Z' },
};
const codeDrift = {
  cause: 'code' as const,
  material: true,
  since: { sha: '7a8b9c', at: '2026-12-15T09:20:00Z' },
};

describe('evidence lifecycle — every arrow in the PRD diagram', () => {
  it('[*] → Valid: new evidence is recorded as valid', () => {
    const [e] = addEvidence([], { ...make('e1'), state: 'stale' }, '2026-12-14T16:05:00Z');
    expect(e!.state).toBe('valid');
  });

  it('Valid → Valid: a cosmetic or editorial edit, or a tests/docs-only commit, changes nothing', () => {
    const e = make('e1');
    expect(applyDrift(e, { ...reqDrift, material: false })).toBe(e);
    expect(applyDrift(e, { ...codeDrift, material: false })).toBe(e);
  });

  it('Valid → Stale: material requirement change', () => {
    expect(applyDrift(make('e1'), reqDrift)).toMatchObject({
      state: 'stale',
      staleCause: 'requirement',
      staleSince: reqDrift.since,
    });
  });

  it('Valid → Stale: material code change', () => {
    expect(applyDrift(make('e1'), codeDrift)).toMatchObject({
      state: 'stale',
      staleCause: 'code',
      staleSince: codeDrift.since,
    });
  });

  it('Stale → Valid: dismissed as non-material, with the reason recorded', () => {
    const stale = applyDrift(make('e1'), reqDrift);
    const out = dismiss(stale, {
      by: 'po-1',
      at: '2026-12-15T11:00:00Z',
      reason: 'Wording only',
      currentVersion: 3,
    });
    expect(out.state).toBe('valid');
    expect(out.staleCause).toBeUndefined();
    expect(out.dismissal).toEqual({
      by: 'po-1',
      at: '2026-12-15T11:00:00Z',
      reason: 'Wording only',
      version: 3,
      prior: { state: 'stale', staleCause: 'requirement', staleSince: reqDrift.since },
    });
  });

  it('Stale → Superseded: re-approved on the current requirement and code', () => {
    const stale = applyDrift(make('e1'), reqDrift);
    const list = addEvidence(
      [stale],
      make('e2', 'qa', { version: 3, at: '2026-12-15T12:00:00Z' }),
      '2026-12-15T12:00:00Z',
    );
    expect(list.map((e) => [e.id, e.state])).toEqual([
      ['e1', 'superseded'],
      ['e2', 'valid'],
    ]);
    expect(list[0]!.supersededBy).toEqual({ id: 'e2', at: '2026-12-15T12:00:00Z', prior: 'stale' });
  });

  it('Valid → Superseded: newer evidence in the same role', () => {
    const list = addEvidence([make('e1')], make('e2'), '2026-12-15T12:00:00Z');
    expect(list[0]).toMatchObject({
      state: 'superseded',
      supersededBy: { id: 'e2', prior: 'valid' },
    });
  });

  it('Superseded → [*]: superseded evidence never changes again', () => {
    const [old] = addEvidence([make('e1')], make('e2'), '2026-12-15T12:00:00Z');
    expect(applyDrift(old!, reqDrift)).toBe(old);
    expect(() =>
      dismiss(old!, { by: 'x', at: '2026-12-15T13:00:00Z', reason: 'r', currentVersion: 3 }),
    ).toThrow(LifecycleError);
  });
});

describe('other transitions', () => {
  it('evidence in another role is not superseded', () => {
    const list = addEvidence([make('dev', 'dev-start')], make('qa1'), '2026-12-15T12:00:00Z');
    expect(list[0]!.state).toBe('valid');
  });

  it('possibly stale (amber, FR-16/FR-37) can become stale, and dismissed', () => {
    const amber = applyDrift(make('e1'), {
      cause: 'design',
      material: true,
      possibly: true,
      since: { at: '2026-12-15T10:00:00Z' },
    });
    expect(amber).toMatchObject({ state: 'possibly-stale', staleCause: 'design' });
    expect(applyDrift(amber, codeDrift)).toMatchObject({ state: 'stale', staleCause: 'code' });
    expect(
      dismiss(amber, { by: 'x', at: '2026-12-15T11:00:00Z', reason: 'Checked', currentVersion: 2 })
        .state,
    ).toBe('valid');
  });

  it('a stale piece of evidence keeps its first cause', () => {
    const stale = applyDrift(make('e1'), reqDrift);
    expect(applyDrift(stale, codeDrift)).toBe(stale);
    expect(applyDrift(stale, { ...codeDrift, possibly: true })).toBe(stale);
  });

  it('a dismissal needs a reason and only applies to stale or possibly-stale evidence', () => {
    const stale = applyDrift(make('e1'), reqDrift);
    expect(() =>
      dismiss(stale, { by: 'x', at: '2026-12-15T11:00:00Z', reason: '  ', currentVersion: 3 }),
    ).toThrow(LifecycleError);
    expect(() =>
      dismiss(make('e1'), { by: 'x', at: '2026-12-15T11:00:00Z', reason: 'r', currentVersion: 3 }),
    ).toThrow(LifecycleError);
  });

  it('undo a dismissal: back to the stale state it had', () => {
    const stale = applyDrift(make('e1'), reqDrift);
    const dismissed = dismiss(stale, {
      by: 'po-1',
      at: '2026-12-15T11:00:00Z',
      reason: 'Wording only',
      currentVersion: 3,
    });
    expect(undoDismissal(dismissed)).toEqual(stale);
    expect(() => undoDismissal(stale)).toThrow(LifecycleError);
  });

  it('undo a re-approval: removes the new evidence and restores what it superseded', () => {
    const stale = applyDrift(make('e1'), reqDrift);
    const list = addEvidence([stale, make('dev', 'dev-start')], make('e2'), '2026-12-15T12:00:00Z');
    expect(undoEvidence(list, 'e2')).toEqual([stale, make('dev', 'dev-start')]);
    expect(() => undoEvidence(list, 'nope')).toThrow(LifecycleError);
  });
});

describe('what the evidence covers', () => {
  it('is its own version and time, or the dismissal point when later', () => {
    const e = make('e1');
    expect(coveredVersion(e)).toBe(2);
    expect(coveredSince(e)).toBe(e.at);
    const dismissed = dismiss(applyDrift(e, reqDrift), {
      by: 'x',
      at: '2026-12-15T11:00:00Z',
      reason: 'r',
      currentVersion: 3,
    });
    expect(coveredVersion(dismissed)).toBe(3);
    expect(coveredSince(dismissed)).toBe('2026-12-15T11:00:00Z');
  });
});
