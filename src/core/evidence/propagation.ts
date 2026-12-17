/**
 * Hierarchy propagation (FR-16, T-0506): a material change to an epic marks its children's
 * sign-offs "possibly stale" (amber, a quick check). Pure; time comes in on the change.
 *
 * A child's "possibly stale" sign-off with cause `requirement` always comes from here: the
 * child's own story changes make sign-offs fully stale, and design changes use cause `design`.
 */
import type { Evidence, IsoTime, Version } from '../types';
import { applyDrift } from './lifecycle';

export interface ParentChange {
  /** The epic's key, e.g. "PAY-1". */
  parentKey: string;
  /** The epic's version that changed. */
  version: number;
  /** When that version was captured; sign-offs before this may rely on the old epic. */
  at: IsoTime;
}

export const isEpic = (issueType: string): boolean => issueType.trim().toLowerCase() === 'epic';

/** The epic's newest version as a change to propagate, if that version is material. */
export function epicChangeFrom(
  parentKey: string,
  versions: readonly Version[],
): ParentChange | null {
  const latest = versions[versions.length - 1];
  if (!latest || !latest.diffFromPrevious.some((d) => d.class === 'material')) return null;
  return { parentKey, version: latest.v, at: latest.capturedAt };
}

const before = (a: IsoTime, b: IsoTime) => Date.parse(a) < Date.parse(b);

/**
 * Mark each valid sign-off given before the change. Idempotent: a sign-off already possibly
 * stale (or stale) stays as it is, and one dismissed as "not material" after the change is left
 * valid, so repeating the same epic change marks nothing new.
 */
export function markPossiblyStale(
  evidence: readonly Evidence[],
  change: ParentChange,
): { evidence: Evidence[]; marked: Evidence[] } {
  const marked: Evidence[] = [];
  const next = evidence.map((e) => {
    if (e.state !== 'valid' || !before(e.at, change.at)) return e;
    if (e.dismissal && !before(e.dismissal.at, change.at)) return e;
    const updated = applyDrift(e, {
      cause: 'requirement',
      material: true,
      possibly: true,
      since: { at: change.at },
    });
    if (updated !== e) marked.push(updated);
    return updated;
  });
  return { evidence: next, marked };
}
