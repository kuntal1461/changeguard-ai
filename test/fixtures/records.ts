/**
 * Whole issue records for the worked examples, before and after the engine ran.
 * Used by the golden tests (engine) and the panel view-model tests (what the screen shows).
 */
import { assess } from '../../src/core/assess';
import { emptyRecord } from '../../src/core/record';
import type { Evidence, IssueRecord, Version } from '../../src/core/types';
import { DEFAULT_ASSESS_CONFIG } from '../../src/shared/config/defaults';
import { PAY_102 } from './pay-102';
import { PAY_118 } from './pay-118';

export const FIXTURE_NOW = '2026-12-16T09:00:00Z';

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

/** PAY-102 as stored before the engine ran on v3 (worked example A). */
export function pay102Record(): IssueRecord {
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

/** PAY-118 as stored before the engine ran on commit 7a8b9c (worked example B). */
export function pay118Record(): IssueRecord {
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

/** The engine's facts for PAY-102 (status, tests, echoes, related items). */
export const PAY_102_FACTS = {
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
};

export const PAY_118_FACTS = {
  status: PAY_118.status,
  fixVersions: [PAY_118.fixVersion],
  linkedTests: PAY_118.linkedTests.map((key) => ({ key })),
  echoes: [],
};

/** Run the engine and store its result on the record, as refreshIssue does. */
function assessed(record: IssueRecord, facts: Parameters<typeof assess>[1], highRisk: string[]) {
  const out = assess(
    record,
    facts,
    { ...DEFAULT_ASSESS_CONFIG, highRiskPaths: highRisk },
    FIXTURE_NOW,
  );
  return { ...record, evidence: out.evidence, assessment: out.assessment };
}

/** PAY-102 after the engine: QA's sign-off on v2 is stale (requirement), 94 Critical. */
export const pay102Assessed = (): IssueRecord =>
  assessed(pay102Record(), PAY_102_FACTS, [...PAY_102.highRiskPaths]);

/** PAY-118 after the engine: QA's sign-off is stale (code 7a8b9c), 76 High. */
export const pay118Assessed = (): IssueRecord =>
  assessed(pay118Record(), PAY_118_FACTS, [...PAY_118.highRiskPaths]);

/** PAY-118 before the refactor commit: QA's sign-off is current. */
export function pay118Current(): IssueRecord {
  const r = pay118Record();
  r.code.events = [];
  return assessed(r, { ...PAY_118_FACTS }, [...PAY_118.highRiskPaths]);
}

/** PAY-102 with no sign-offs yet: tracked, never approved. */
export function pay102NotApproved(): IssueRecord {
  const r = pay102Record();
  r.evidence = [];
  return assessed(r, { ...PAY_102_FACTS, status: 'In Progress' }, []);
}

/** PAY-102 with QA and Product both stale on the requirement (the release 2.4 demo story). */
export function pay102TwoStale(): IssueRecord {
  const r = pay102Assessed();
  const qa = r.evidence.find((e) => e.kind === 'qa')!;
  r.evidence.push({ ...qa, id: 'e3', kind: 'product', by: 'po-account' });
  return r;
}
