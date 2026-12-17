/**
 * getRequirementHistory (FR-2, FR-5, FR-30): every stored version of the story with its
 * classified changes and the editor's reason, the sign-offs bound to each version, and the
 * text changes since each stale sign-off. Read as the user; brought up to date first.
 */
import { coveredVersion } from '../core/evidence/lifecycle';
import type { IssueRecord } from '../core/types';
import { roleLabel } from '../core/summary/property-summary';
import type { TrackingDeps } from './deps';
import {
  changeCitations,
  issueRef,
  latestVersion,
  liveSignOffs,
  requirementStale,
  signOffCitation,
  textChangesSince,
  type TextChange,
} from './citations';
import { currentRecord } from './open-issue';

export interface ChangesSinceSignOff {
  role: string;
  fromVersion: number;
  toVersion: number;
  /** Missing when the text of the signed-off version is no longer stored. */
  changes?: TextChange[];
  textNoLongerStored?: boolean;
}

/** The history as citable plain data. Pure. */
export function requirementHistory(record: IssueRecord, siteUrl?: string) {
  const live = liveSignOffs(record);
  return {
    issue: issueRef(record.issueKey, siteUrl),
    currentVersion: latestVersion(record)?.v ?? 0,
    /** Oldest first. Only the last 20 versions are kept. */
    versions: record.versions.map((v) => ({
      version: v.v,
      at: v.capturedAt,
      by: v.by,
      ...(v.reason ? { reason: v.reason } : {}),
      quickSavesMerged: v.coalescedSaves,
      changes: changeCitations(v.diffFromPrevious),
      approvedBy: live
        .filter((e) => coveredVersion(e) === v.v)
        .map((e) => ({ role: roleLabel(e.kind), by: e.by, state: signOffCitation(e).state })),
    })),
    signOffs: live.map(signOffCitation),
    /** For each sign-off made stale by a requirement change: the text from its version to now. */
    changesSinceSignOff: requirementStale(record).map((e): ChangesSinceSignOff => {
      const from = coveredVersion(e);
      const changes = textChangesSince(record, from);
      return {
        role: roleLabel(e.kind),
        fromVersion: from,
        toVersion: latestVersion(record)?.v ?? from,
        ...(changes ? { changes } : { textNoLongerStored: true }),
      };
    }),
  };
}

export type RequirementHistory = ReturnType<typeof requirementHistory>;

export async function getRequirementHistory(
  deps: TrackingDeps,
  input: { issueKey: string; siteUrl?: string },
): Promise<RequirementHistory> {
  return requirementHistory(await currentRecord(deps, input.issueKey), input.siteUrl);
}
