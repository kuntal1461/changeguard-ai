/**
 * Evidence lifecycle (FR-9, FR-16, FR-23; PRD "Approval lifecycle"):
 *   [*] → Valid → Stale (requirement or code drift) → Valid (dismissed with reason)
 *   Valid/Stale → Superseded (newer evidence in the same role); Superseded is final.
 * Plus "possibly stale" (amber) and undo for dismissals and re-approvals. Pure.
 */
import type { AccountId, DriftType, Evidence, IsoTime, StaleSince } from '../types';

export class LifecycleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LifecycleError';
  }
}

export interface Drift {
  cause: DriftType;
  /** Only material changes affect evidence. */
  material: boolean;
  /** Amber "possibly stale" (epic changes, design doc changes). */
  possibly?: boolean;
  since: StaleSince;
}

/** Apply a detected change. Returns the same object when nothing changes. */
export function applyDrift(e: Evidence, drift: Drift): Evidence {
  if (!drift.material || e.state === 'superseded' || e.state === 'stale') return e;
  if (drift.possibly) {
    if (e.state === 'possibly-stale') return e;
    return { ...e, state: 'possibly-stale', staleCause: drift.cause, staleSince: drift.since };
  }
  return { ...e, state: 'stale', staleCause: drift.cause, staleSince: drift.since };
}

/** "Not material": back to valid, covering changes up to `currentVersion` and `at`. */
export function dismiss(
  e: Evidence,
  d: { by: AccountId; at: IsoTime; reason: string; currentVersion: number },
): Evidence {
  if (e.state !== 'stale' && e.state !== 'possibly-stale') {
    throw new LifecycleError(`Only stale evidence can be dismissed (${e.id} is ${e.state}).`);
  }
  const reason = d.reason.trim();
  if (!reason) throw new LifecycleError('A dismissal needs a reason.');
  const { staleCause, staleSince, ...rest } = e;
  return {
    ...rest,
    state: 'valid',
    dismissal: {
      by: d.by,
      at: d.at,
      reason,
      version: d.currentVersion,
      prior: {
        state: e.state,
        ...(staleCause ? { staleCause } : {}),
        ...(staleSince ? { staleSince } : {}),
      },
    },
  };
}

export function undoDismissal(e: Evidence): Evidence {
  if (!e.dismissal || e.state !== 'valid')
    throw new LifecycleError(`${e.id} has no dismissal to undo.`);
  const { dismissal, ...rest } = e;
  const { state, staleCause, staleSince } = dismissal.prior;
  return {
    ...rest,
    state,
    ...(staleCause ? { staleCause } : {}),
    ...(staleSince ? { staleSince } : {}),
  };
}

/** Record new evidence (valid); earlier live evidence in the same role becomes superseded. */
export function addEvidence(list: readonly Evidence[], next: Evidence, at: IsoTime): Evidence[] {
  const updated = list.map((e): Evidence => {
    if (e.kind !== next.kind || e.state === 'superseded') return e;
    return { ...e, state: 'superseded', supersededBy: { id: next.id, at, prior: e.state } };
  });
  const fresh: Evidence = { ...next, state: 'valid' };
  delete fresh.staleCause;
  delete fresh.staleSince;
  delete fresh.dismissal;
  delete fresh.supersededBy;
  return [...updated, fresh];
}

/** Undo recording `id`: remove it and restore the evidence it superseded. */
export function undoEvidence(list: readonly Evidence[], id: string): Evidence[] {
  if (!list.some((e) => e.id === id)) throw new LifecycleError(`No evidence ${id} to undo.`);
  return list
    .filter((e) => e.id !== id)
    .map((e) => {
      if (e.supersededBy?.id !== id) return e;
      const { supersededBy, ...rest } = e;
      return { ...rest, state: supersededBy.prior };
    });
}

/** The requirement version the evidence now covers (its own, or the dismissal's if later). */
export const coveredVersion = (e: Evidence): number =>
  Math.max(e.version, e.dismissal?.version ?? 0);

/** Code changes before this time are covered (sign-off time, or the dismissal's if later). */
export const coveredSince = (e: Evidence): IsoTime =>
  e.dismissal && Date.parse(e.dismissal.at) > Date.parse(e.at) ? e.dismissal.at : e.at;
