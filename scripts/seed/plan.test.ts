import { describe, expect, it } from 'vitest';
import { PAY_102 } from '../../test/fixtures/pay-102';
import { PAY_118 } from '../../test/fixtures/pay-118';
import { TYPO_FIX } from '../../test/fixtures/small-changes';
import { adfToText } from '../../src/core/requirement/normalise';
import { splitAcItems } from '../../src/core/requirement/ac-items';
import {
  COMMIT_118_DRIFT,
  ISSUES,
  LINKS,
  PAGES,
  PAY_102_V3_SAVES,
  PAY_118_DRIFT,
  PAY_118_QA_HEAD,
  PR_57,
  batches,
  buildPlan,
  describeStep,
  issueNumber,
  placeholdersNeeded,
  relationFromSide,
  toAdf,
  toAdfList,
  type Step,
} from './plan';

const plan = buildPlan();
const ids = (steps: Step[]) => steps.map((s) => s.id);
const indexOf = (id: string) => {
  const i = ids(plan).indexOf(id);
  expect(i, id).toBeGreaterThanOrEqual(0);
  return i;
};
const issue = (key: string) => ISSUES.find((i) => i.key === key)!;

describe('demo issues', () => {
  it('lands on PAY-100…140 in ascending order, so the key counter only moves forward', () => {
    const numbers = ISSUES.map((i) => issueNumber(i.key));
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    expect(numbers[0]).toBe(100);
    expect(numbers.at(-1)).toBe(140);
    expect(new Set(ISSUES.map((i) => i.summary)).size).toBe(ISSUES.length); // summaries identify issues on re-runs
  });

  it('has the issues both worked examples need', () => {
    const keys = ISSUES.map((i) => i.key);
    for (const k of [
      PAY_102.issueKey,
      ...PAY_102.subtasks,
      ...PAY_102.dependents,
      ...PAY_102.linkedTests,
      PAY_118.issueKey,
      ...PAY_118.linkedTests,
      'PAY-100',
      'PAY-130',
      'PAY-140',
    ])
      expect(keys).toContain(k);
    expect(issue('PAY-103')).toMatchObject({ type: 'Sub-task', parent: 'PAY-102' });
    expect(issue('PAY-102').fixVersion).toBe(true);
    expect(issue('PAY-118').fixVersion).toBe(true);
  });

  it('creates parents before children', () => {
    const order = ISSUES.map((i) => i.key);
    for (const i of ISSUES)
      if (i.parent) expect(order.indexOf(i.parent)).toBeLessThan(order.indexOf(i.key));
  });

  it('links 3 tests to PAY-102, 2 to PAY-118, and PAY-102 blocks PAY-104', () => {
    const testsOf = (k: string) =>
      LINKS.filter((l) => l.relation === 'tests' && l.to === k).map((l) => l.from);
    expect(testsOf('PAY-102')).toEqual([...PAY_102.linkedTests]);
    expect(testsOf('PAY-118')).toEqual([...PAY_118.linkedTests]);
    expect(LINKS).toContainEqual({
      type: 'Blocks',
      from: 'PAY-102',
      relation: 'blocks',
      to: 'PAY-104',
    });
  });

  it('keeps "1,00,000" only where the echoes are (PAY-130 and the Payment limits spec)', () => {
    const withOld = ISSUES.filter((i) => i.description.includes('1,00,000')).map((i) => i.key);
    expect(withOld).toEqual(['PAY-130']);
    expect(PAGES.filter((p) => p.body.includes('1,00,000')).map((p) => p.title)).toEqual([
      'Payment limits spec',
    ]);
    // the test issues, AC and other stories must not add a third echo
    expect((issue('PAY-102').acceptanceCriteria ?? []).join(' ')).not.toContain('1,00,000');
  });

  it('links only the spec to PAY-102 (one page in the impact set), the design doc to the epic', () => {
    expect(PAGES.filter((p) => p.linkTo === 'PAY-102').map((p) => p.title)).toEqual([
      ...PAY_102.confluencePages,
    ]);
    expect(PAGES.find((p) => p.title === 'Limit service design')?.linkTo).toBe('PAY-100');
  });
});

describe('worked example A (PAY-102) order', () => {
  it('starts development on v1, approves v2 at PR #41, then edits v3 in three quick saves', () => {
    const create = indexOf('issue:PAY-102');
    const devStart = indexOf('PAY-102:dev-start');
    const v2 = indexOf('PAY-102:v2');
    const pr41 = indexOf('pr:41');
    const qa = indexOf('PAY-102:qa-approved');
    const saves = [1, 2, 3].map((n) => indexOf(`PAY-102:v3-save-${n}`));
    expect(create).toBeLessThan(devStart);
    expect(devStart).toBeLessThan(v2);
    expect(v2).toBeLessThan(qa);
    expect(pr41).toBeLessThan(qa);
    expect(qa).toBeLessThan(saves[0]!);
    expect(saves).toEqual([...saves].sort((a, b) => a - b));
  });

  it('uses the fixture texts: v2 exactly, and the last quick save is v3', () => {
    const v2 = plan.find((s) => s.id === 'PAY-102:v2');
    expect(v2).toMatchObject({ kind: 'jira.edit', description: PAY_102.descriptionV2 });
    expect(PAY_102_V3_SAVES.at(-1)).toBe(PAY_102.descriptionV3);
    expect(PAY_102_V3_SAVES).toHaveLength(PAY_102.v3Saves.length);
    const reason = plan.find((s) => s.id === 'PAY-102:v3-reason');
    expect(reason).toMatchObject({ kind: 'jira.comment' });
    expect(reason && 'text' in reason ? reason.text : '').toContain(PAY_102.v3Reason);
  });

  it('PR #41 is the PAY-102 branch with the fixture files', () => {
    const pr = plan.find((s) => s.kind === 'bitbucket.pr' && s.pr.number === 41);
    expect(pr).toMatchObject({
      pr: { title: PAY_102.pr41.title, branch: 'PAY-102-transaction-limit' },
    });
    const files = plan
      .filter(
        (s) => s.kind === 'bitbucket.commit' && s.commit.branch === 'PAY-102-transaction-limit',
      )
      .flatMap((s) => (s.kind === 'bitbucket.commit' ? Object.keys(s.commit.files) : []));
    expect(files.sort()).toEqual([...PAY_102.pr41.files].sort());
  });
});

describe('worked example B (PAY-118) order', () => {
  it('uses the fixture ids for the QA head, the drift commit and PR #57', () => {
    const qa = PAY_118.evidence[0]!;
    expect(PAY_118_QA_HEAD).toBe(qa.codeBaseline.shas[0]);
    expect(PR_57.number).toBe(qa.codeBaseline.prs[0]!.id);
    expect(PAY_118_DRIFT).toEqual({
      sha: PAY_118.codeEventsAfterQa[0]!.sha,
      message: PAY_118.codeEventsAfterQa[0]!.message,
    });
  });

  it('approves at PR #57, then pushes "Refactor limit rounding" and merges #57', () => {
    const pr57 = indexOf('pr:57');
    const qa = indexOf('PAY-118:qa-approved');
    const drift = indexOf(`commit:PAY-118-rounding:${PAY_118_DRIFT.message}`);
    const merge = indexOf('merge:57');
    expect(pr57).toBeLessThan(qa);
    expect(qa).toBeLessThan(drift);
    expect(drift).toBeLessThan(merge);
    expect(indexOf('pr:41')).toBeLessThan(pr57); // PR numbers are used in order
  });

  it('the drift commit touches exactly the two high-risk payment files', () => {
    expect(Object.keys(COMMIT_118_DRIFT.files).sort()).toEqual(
      [...PAY_118.codeEventsAfterQa[0]!.files].sort(),
    );
    expect(COMMIT_118_DRIFT.standsFor).toBe('7a8b9c');
    const commits = plan.filter(
      (s) => s.kind === 'bitbucket.commit' && s.commit.branch === 'PAY-118-rounding',
    );
    expect(commits).toHaveLength(3); // requirements.md §6: 3 commits on PAY-118-rounding
  });
});

describe('PAY-140 contrast', () => {
  it('gets only a typo fix and a test-only commit after QA', () => {
    const drift = plan.filter((s) => s.phase === 'drift' && JSON.stringify(s).includes('PAY-140'));
    expect(drift.map((s) => s.kind).sort()).toEqual(['bitbucket.commit', 'jira.edit']);
    expect(drift.find((s) => s.kind === 'jira.edit')).toMatchObject({
      description: TYPO_FIX.after,
    });
    const commit = drift.find((s) => s.kind === 'bitbucket.commit');
    const files = commit?.kind === 'bitbucket.commit' ? Object.keys(commit.commit.files) : [];
    expect(files).toEqual(['test/payment/LimitValidatorTest.java']);
    expect(indexOf('PAY-140:qa-approved')).toBeLessThan(indexOf('PAY-140:typo-fix'));
  });
});

describe('buildPlan', () => {
  it('has unique step ids', () => {
    expect(new Set(ids(plan)).size).toBe(plan.length);
  });

  it('filters by phase and system, keeping only waits that follow a kept step', () => {
    const setup = buildPlan({ phases: ['setup'] });
    expect(setup.every((s) => s.phase === 'setup')).toBe(true);
    const bb = buildPlan({ only: ['bitbucket'] });
    expect(bb.every((s) => s.kind.startsWith('bitbucket.') || s.kind === 'wait')).toBe(true);
    expect(bb.some((s) => s.kind === 'wait')).toBe(true);
    expect(bb[0]?.kind).not.toBe('wait');
    const confluence = buildPlan({ only: ['confluence'] });
    expect(confluence.some((s) => s.kind === 'wait')).toBe(false);
  });

  it('describes every step in one line', () => {
    for (const s of plan) {
      const line = describeStep(s);
      expect(line.length).toBeGreaterThan(5);
      expect(line).not.toContain('\n');
    }
  });
});

describe('helpers', () => {
  it('issueNumber', () => {
    expect(issueNumber('PAY-102')).toBe(102);
    expect(() => issueNumber('PAY')).toThrow();
  });

  it('placeholdersNeeded and batches', () => {
    expect(placeholdersNeeded(3, 100)).toBe(97);
    expect(placeholdersNeeded(100, 100)).toBe(0);
    expect(placeholdersNeeded(105, 100)).toBe(0);
    expect(batches(97, 50)).toEqual([50, 47]);
    expect(batches(0, 50)).toEqual([]);
  });

  it('toAdf makes paragraphs that normalise back to the same text', () => {
    const doc = toAdf(PAY_102.descriptionV3);
    expect(doc.content).toHaveLength(1);
    expect(adfToText(doc)).toBe(adfToText(PAY_102.descriptionV3));
    expect(toAdf('a\n\nb').content).toHaveLength(2);
  });

  it('toAdfList makes one list item per AC item', () => {
    const doc = toAdfList(['one', 'two']);
    expect(doc.content[0]?.type).toBe('orderedList');
    expect(doc.content[0]?.content).toHaveLength(2);
    const ac = ISSUES.find((i) => i.key === 'PAY-102')!.acceptanceCriteria!;
    expect(splitAcItems(adfToText(toAdfList(ac)))).toHaveLength(ac.length);
  });

  it('relationFromSide reads a link the way ChangeGuard does', () => {
    const type = { inward: 'is blocked by', outward: 'blocks' };
    expect(relationFromSide({ type, outwardIssue: { key: 'PAY-104' } })).toEqual({
      key: 'PAY-104',
      relation: 'blocks',
    });
    expect(relationFromSide({ type, inwardIssue: { key: 'PAY-102' } })).toEqual({
      key: 'PAY-102',
      relation: 'is blocked by',
    });
    expect(relationFromSide({ type })).toBeUndefined();
  });
});
