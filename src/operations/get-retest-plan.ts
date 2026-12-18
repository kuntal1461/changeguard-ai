/**
 * getRetestPlan (FR-13, FR-19, FR-30): what to retest and check, in order, with a reason for
 * each. Tests that cover a changed acceptance criterion come first; tests that cover only
 * unchanged criteria are listed as not needed. Linked issues the user cannot see are left out.
 */
import { coveredVersion } from '../core/evidence/lifecycle';
import { roleLabel } from '../core/summary/property-summary';
import type { ImpactItem, IssueRecord } from '../core/types';
import { copy } from '../shared/copy';
import {
  codeStale,
  diffsAfter,
  issueRef,
  latestVersion,
  materialCodeAfterStale,
  oldestStaleVersion,
  requirementStale,
  shortSha,
} from './citations';
import {
  getChangeImpact,
  impactCitation,
  type ChangeImpact,
  type ChangeImpactDeps,
} from './get-change-impact';

const r = copy.agent.retest;

/** The AC ids changed after the oldest stale sign-off's version. Pure. */
export function changedCriteria(record: IssueRecord): string[] {
  const from = oldestStaleVersion(record);
  if (from === undefined) return [];
  const ids = diffsAfter(record, from).flatMap((d) =>
    d.acId && d.class !== 'cosmetic' ? [d.acId] : [],
  );
  return [...new Set(ids)];
}

function testReason(record: IssueRecord, item: ImpactItem, changed: readonly string[]): string {
  const latest = latestVersion(record)?.v ?? 0;
  const hits = (item.covers ?? []).filter((id) => changed.includes(id));
  if (hits.length) return r.coversChanged(hits, latest);
  const req = requirementStale(record);
  if (req.length) {
    const roles = [...new Set(req.map((e) => roleLabel(e.kind)))];
    return r.requirementChanged(roles, Math.min(...req.map(coveredVersion)), latest);
  }
  const commits = materialCodeAfterStale(record).map((c) => shortSha(c.sha));
  if (codeStale(record).length) return r.codeChanged(commits);
  return r.linked;
}

function reasonFor(record: IssueRecord, item: ImpactItem, changed: readonly string[]): string {
  switch (item.kind) {
    case 'test':
      return testReason(record, item, changed);
    case 'subtask':
      return r.subtask;
    case 'child':
      return r.child;
    case 'dependent':
      return r.dependent;
    case 'page':
      return r.page;
    case 'file':
      return r.file(item.pr);
    default:
      return r.design;
  }
}

/** True when the test names the criteria it covers and none of them changed. */
export const coversOnlyUnchanged = (item: ImpactItem, changed: readonly string[]) =>
  item.kind === 'test' &&
  changed.length > 0 &&
  (item.covers?.length ?? 0) > 0 &&
  !item.covers!.some((id) => changed.includes(id));

/** The plan as citable plain data. Pure. */
export function retestPlan({ record, hidden }: ChangeImpact, siteUrl?: string) {
  const changed = changedCriteria(record);
  const items = record.assessment?.impact ?? [];
  const needed = items.filter((i) => !coversOnlyUnchanged(i, changed));
  const notNeeded = items.filter((i) => coversOnlyUnchanged(i, changed));
  const newest = materialCodeAfterStale(record).at(-1);
  const stale = record.evidence.some((e) => e.state === 'stale');
  return {
    issue: issueRef(record.issueKey, siteUrl),
    currentVersion: latestVersion(record)?.v ?? 0,
    anythingStale: stale,
    changedCriteria: changed,
    /** Retest on a build that contains this commit (the newest code after sign-off). */
    ...(newest ? { retestOnCommit: shortSha(newest.sha) } : {}),
    steps: needed.map((i, n) => ({
      step: n + 1,
      ...impactCitation(i, siteUrl),
      reason: reasonFor(record, i, changed),
    })),
    notNeeded: notNeeded.map((i) => ({
      ...impactCitation(i, siteUrl),
      reason: r.notNeeded(i.covers ?? []),
    })),
    hiddenItems: hidden,
  };
}

export type RetestPlan = ReturnType<typeof retestPlan>;

export async function getRetestPlan(
  deps: ChangeImpactDeps,
  input: { issueKey: string; siteUrl?: string },
): Promise<RetestPlan> {
  return retestPlan(await getChangeImpact(deps, input.issueKey), input.siteUrl);
}
