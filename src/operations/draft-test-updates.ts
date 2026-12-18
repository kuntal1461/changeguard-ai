/**
 * draftTestUpdates (FR-24, FR-30): the acceptance criteria (and other requirement text) that
 * changed since the stale sign-off, before and after, with the linked tests that cover them.
 * Rovo writes the Given/When/Then text from this; nothing is created here.
 */
import { copy } from '../shared/copy';
import {
  diffsAfter,
  issueRef,
  latestVersion,
  oldestStaleVersion,
  textChangesSince,
  type TextChange,
} from './citations';
import { getChangeImpact, type ChangeImpact, type ChangeImpactDeps } from './get-change-impact';
import { coversOnlyUnchanged } from './get-retest-plan';

/** Fields worth a test: the acceptance criteria and the description. */
const TESTABLE = new Set(['acceptanceCriteria', 'description', 'summary']);

/** The drafting brief as citable plain data. Pure. */
export function testUpdateBrief({ record }: ChangeImpact, siteUrl?: string) {
  const latest = latestVersion(record);
  const to = latest?.v ?? 0;
  const stale = oldestStaleVersion(record);
  // With no stale sign-off, compare against the version before the latest.
  const from = stale ?? Math.max(1, to - 1);
  const changes: TextChange[] = (textChangesSince(record, from) ?? []).filter((c) =>
    TESTABLE.has(c.field),
  );
  const diffs = diffsAfter(record, from);
  const detail = (c: TextChange) => {
    const d = diffs.filter((x) => x.field === c.field && x.acId === c.criterion);
    const numbers = [...new Set(d.flatMap((x) => x.numbers ?? []))];
    const conditions = [...new Set(d.flatMap((x) => x.conditions ?? []))];
    return {
      ...c,
      ...(numbers.length ? { numbers } : {}),
      ...(conditions.length ? { conditions } : {}),
    };
  };
  const criteria = changes.flatMap((c) => (c.criterion ? [c.criterion] : []));
  const tests = (record.assessment?.impact ?? []).filter(
    (i) => i.kind === 'test' && i.key && !coversOnlyUnchanged(i, criteria),
  );
  return {
    issue: issueRef(record.issueKey, siteUrl),
    fromVersion: from,
    toVersion: to,
    sinceSignOff: stale !== undefined,
    ...(latest?.reason ? { reason: latest.reason } : {}),
    changedCriteria: changes.filter((c) => c.criterion).map(detail),
    otherChanges: changes.filter((c) => !c.criterion).map(detail),
    textAvailable: textChangesSince(record, from) !== undefined,
    testsToUpdate: tests.map((t) => ({
      ...issueRef(t.key!, siteUrl),
      ...(t.title ? { title: t.title } : {}),
      ...(t.covers?.length ? { covers: t.covers } : {}),
    })),
    instructions: changes.length ? copy.agent.draft.instructions : copy.agent.draft.nothingChanged,
  };
}

export type TestUpdateBrief = ReturnType<typeof testUpdateBrief>;

export async function draftTestUpdates(
  deps: ChangeImpactDeps,
  input: { issueKey: string; siteUrl?: string },
): Promise<TestUpdateBrief> {
  return testUpdateBrief(await getChangeImpact(deps, input.issueKey), input.siteUrl);
}
