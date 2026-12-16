/**
 * Step 1 of the change engine (FR-3, architecture.md "Step 1: coalesce").
 * A save by the same editor less than N minutes after the previous version, when no
 * evidence is bound to that version, replaces it instead of creating a new version.
 * Pure: times come in as ISO strings.
 */
import type { AccountId, Evidence, IsoTime, Version } from '../types';

/** Actor used when the editor is not known (e.g. the panel noticed the change first). Never merged. */
export const UNKNOWN_ACTOR = 'unknown';

const minutesBetween = (from: IsoTime, to: IsoTime) => (Date.parse(to) - Date.parse(from)) / 60_000;

export function shouldCoalesce(
  previous: Version | undefined,
  save: { by: AccountId; at: IsoTime },
  evidence: readonly Evidence[],
  windowMinutes: number,
): boolean {
  if (!previous || previous.by !== save.by || save.by === UNKNOWN_ACTOR) return false;
  const gap = minutesBetween(previous.capturedAt, save.at);
  if (!(gap >= 0 && gap < windowMinutes)) return false;
  return !evidence.some((e) => e.version === previous.v);
}

/**
 * Add a candidate version (from `versionFor`) to the list, coalescing when allowed.
 * If a coalesced save brings the text back to the version before, the in-between
 * version is dropped. Returns a new array.
 */
export function addVersion(
  versions: readonly Version[],
  candidate: Version,
  evidence: readonly Evidence[],
  windowMinutes: number,
  allowMerge = true,
): Version[] {
  const previous = versions[versions.length - 1];
  if (
    !allowMerge ||
    !shouldCoalesce(
      previous,
      { by: candidate.by, at: candidate.capturedAt },
      evidence,
      windowMinutes,
    )
  ) {
    return [...versions, candidate];
  }
  const before = versions.slice(0, -1);
  if (before[before.length - 1]?.hash === candidate.hash) return before;
  const merged: Version = {
    ...candidate,
    v: previous!.v,
    coalescedSaves: previous!.coalescedSaves + 1,
    ...(previous!.reason !== undefined ? { reason: previous!.reason } : {}),
  };
  return [...before, merged];
}
