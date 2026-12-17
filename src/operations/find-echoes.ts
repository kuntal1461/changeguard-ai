/**
 * findEchoes (FR-14, FR-30): issues and pages that still mention a value the story removed,
 * such as the old limit "1,00,000". Linked issues the user cannot see are left out.
 * The echoes are found by the echo worker (operations/scan-echoes.ts, as the app, once per
 * version) and stored on the assessment; this only reads them, as the user.
 */
import type { IssueRecord } from '../core/types';
import { diffsAfter, issueRef, latestVersion, oldestStaleVersion } from './citations';
import {
  echoCitation,
  getChangeImpact,
  type ChangeImpact,
  type ChangeImpactDeps,
} from './get-change-impact';

/** Values removed since the oldest stale sign-off (or by the latest version). Pure. */
export function removedValues(record: IssueRecord): string[] {
  const from = oldestStaleVersion(record);
  const diffs =
    from === undefined ? (latestVersion(record)?.diffFromPrevious ?? []) : diffsAfter(record, from);
  return [...new Set(diffs.flatMap((d) => d.removedValues ?? []))];
}

/** The echoes as citable plain data. Pure. */
export function echoes({ record, hidden }: ChangeImpact, siteUrl?: string) {
  const found = record.assessment?.echoes ?? [];
  return {
    issue: issueRef(record.issueKey, siteUrl),
    currentVersion: latestVersion(record)?.v ?? 0,
    removedValues: removedValues(record),
    echoes: found.map((e) => echoCitation(e, siteUrl)),
    hiddenItems: hidden,
  };
}

export type Echoes = ReturnType<typeof echoes>;

export async function findEchoes(
  deps: ChangeImpactDeps,
  input: { issueKey: string; siteUrl?: string },
): Promise<Echoes> {
  return echoes(await getChangeImpact(deps, input.issueKey), input.siteUrl);
}
