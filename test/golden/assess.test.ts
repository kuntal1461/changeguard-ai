/**
 * Golden tests (T-0602): the PRD's worked examples run through the real engine (core/assess.ts)
 * must give exactly the score, band, rules, points and reasons in the fixtures.
 */
import { describe, expect, it } from 'vitest';
import { assess } from '../../src/core/assess';
import { emptyRecord } from '../../src/core/record';
import type { Evidence, IssueRecord, Version } from '../../src/core/types';
import { DEFAULT_ASSESS_CONFIG } from '../../src/shared/config/defaults';
import { PAY_102 } from '../fixtures/pay-102';
import { PAY_118 } from '../fixtures/pay-118';

const version = (
  v: number,
  description: string,
  at: string,
  by: string,
  extra: Partial<Version> = {},
): Version => ({
  v,
  hash: `h${v}`,
  capturedAt: at,
  by,
  coalescedSaves: 1,
  fields: { summary: 'Implement payment transaction limit', description },
  diffFromPrevious: [],
  ...extra,
});

function recordA(): IssueRecord {
  return {
    ...emptyRecord({
      issueId: '10102',
      issueKey: PAY_102.issueKey,
      projectKey: PAY_102.projectKey,
    }),
    versions: [
      version(1, 'Maximum transaction amount is ₹2,00,000.', '2026-12-11T10:00:00Z', 'po-account'),
      version(2, PAY_102.descriptionV2, '2026-12-13T10:00:00Z', 'po-account'),
      version(3, PAY_102.descriptionV3, PAY_102.v3Saves[2]!.at, 'po-account', {
        coalescedSaves: 3,
        reason: PAY_102.v3Reason,
      }),
    ],
    evidence: PAY_102.evidence.map((e) => ({ ...e }) as Evidence),
    code: {
      source: 'bitbucket',
      prs: [{ ...PAY_102.pr41, files: [...PAY_102.pr41.files] }],
      events: [],
    },
  };
}

function recordB(): IssueRecord {
  return {
    ...emptyRecord({
      issueId: '10118',
      issueKey: PAY_118.issueKey,
      projectKey: PAY_118.projectKey,
    }),
    versions: [
      version(1, 'Round limit checks to two decimals.', '2026-12-10T10:00:00Z', 'po-account'),
    ],
    evidence: PAY_118.evidence.map((e) => ({ ...e }) as Evidence),
    code: {
      source: 'bitbucket',
      prs: [{ id: 57, title: 'PAY-118 rounding', state: 'MERGED', headSha: '7a8b9c' }],
      events: PAY_118.codeEventsAfterQa.map((e) => ({ ...e, files: [...(e.files ?? [])] })),
    },
  };
}

const NOW = '2026-12-16T09:00:00Z';

describe('golden: worked example A (PAY-102, requirement drift)', () => {
  const out = assess(
    recordA(),
    {
      status: PAY_102.status,
      fixVersions: [PAY_102.fixVersion],
      linkedTests: PAY_102.linkedTests.map((key) => ({ key })),
      echoes: [...PAY_102.echoes],
      names: { 'qa-account': 'the QA lead' },
      related: {
        tests: PAY_102.linkedTests.map((key) => ({ key })),
        subtasks: PAY_102.subtasks.map((key) => ({ key })),
        dependents: PAY_102.dependents.map((key) => ({ key })),
        pages: [{ pageId: '9001', title: PAY_102.confluencePages[0]! }],
        prs: [{ id: PAY_102.pr41.id, files: [...PAY_102.pr41.files] }],
      },
    },
    { ...DEFAULT_ASSESS_CONFIG, highRiskPaths: [...PAY_102.highRiskPaths] },
    NOW,
  );

  it('scores 94, Critical', () => {
    expect(out.assessment.score).toBe(94);
    expect(out.assessment.band).toBe('Critical');
  });

  it('fires exactly the PRD rules, in order, with the same points and reasons', () => {
    expect(out.assessment.rules).toEqual(PAY_102.expected.rules);
  });

  it('lists the PRD impact set: 3 tests, 1 sub-task, 1 dependent, 1 page, 2 files', () => {
    const count = (kind: string, action: string) =>
      out.assessment.impact.filter((i) => i.kind === kind && i.action === action).length;
    expect([
      count('test', 'Retest'),
      count('subtask', 'Review'),
      count('dependent', 'Check'),
      count('page', 'Update'),
      count('file', 'Review'),
    ]).toEqual([3, 1, 1, 1, 2]);
    expect(out.assessment.impact.filter((i) => i.kind === 'file').map((i) => i.path)).toEqual([
      ...PAY_102.pr41.files,
    ]);
  });

  it('marks the QA approval stale because of the requirement, since v3', () => {
    const qa = out.evidence.find((e) => e.kind === 'qa')!;
    expect(qa).toMatchObject({
      state: 'stale',
      staleCause: 'requirement',
      staleSince: { version: 3 },
    });
    expect(out.assessment.drift).toEqual(['requirement']);
  });
});

describe('golden: worked example B (PAY-118, implementation drift)', () => {
  const out = assess(
    recordB(),
    {
      status: PAY_118.status,
      fixVersions: [PAY_118.fixVersion],
      linkedTests: PAY_118.linkedTests.map((key) => ({ key })),
      echoes: [],
    },
    { ...DEFAULT_ASSESS_CONFIG, highRiskPaths: [...PAY_118.highRiskPaths] },
    NOW,
  );

  it('scores 76, High', () => {
    expect(out.assessment.score).toBe(76);
    expect(out.assessment.band).toBe('High');
  });

  it('fires exactly the PRD rules, in order, with the same points and reasons', () => {
    expect(out.assessment.rules).toEqual(PAY_118.expected.rules);
  });

  it('marks the QA approval stale because of the code, since 7a8b9c', () => {
    const qa = out.evidence.find((e) => e.kind === 'qa')!;
    expect(qa).toMatchObject({ state: 'stale', staleCause: 'code', staleSince: { sha: '7a8b9c' } });
    expect(out.assessment.drift).toEqual(['code']);
  });
});

describe('golden: harmless changes stay quiet', () => {
  it('a test-only commit after QA leaves the evidence valid and the score 0', () => {
    const r = recordB();
    r.code.events = [
      {
        ...r.code.events[0]!,
        sha: '9c0d1e',
        files: ['src/test/java/RoundingTest.java', 'docs/limits.md'],
      },
    ];
    const out = assess(
      r,
      { status: 'QA Approved', fixVersions: [], linkedTests: [], echoes: [] },
      DEFAULT_ASSESS_CONFIG,
      NOW,
    );
    expect(out.evidence[0]!.state).toBe('valid');
    expect(out.assessment).toMatchObject({ score: 0, rules: [], drift: [] });
  });

  it('a typo fix after QA leaves the evidence valid and the score 0', () => {
    const r = recordA();
    const summary = 'Implement payment transaction limit';
    r.versions[1] = {
      ...r.versions[1]!,
      fields: { summary, description: 'Maximum transaction amuont is ₹1,00,000.' },
    };
    r.versions[2] = {
      ...r.versions[2]!,
      fields: { summary, description: 'Maximum transaction amount is ₹1,00,000.' },
    };
    const out = assess(
      r,
      { status: 'QA Approved', fixVersions: [], linkedTests: [], echoes: [] },
      DEFAULT_ASSESS_CONFIG,
      NOW,
    );
    expect(out.evidence.find((e) => e.kind === 'qa')!.state).toBe('valid');
    expect(out.assessment.score).toBe(0);
  });
});
