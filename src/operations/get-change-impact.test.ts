import { beforeEach, describe, expect, it } from 'vitest';
import { pay102Assessed } from '../../test/fixtures/records';
import { FakeJira } from '../adapters/jira/fake';
import type { IssueData } from '../adapters/jira/issues';
import { FakeVisibility, type IssueVisibilityPort } from '../adapters/jira/visibility';
import { createConfigStore } from '../adapters/storage/config';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore, type RecordStore } from '../adapters/storage/records';
import { normaliseFields } from '../core/requirement/normalise';
import { snapshot } from '../core/requirement/snapshot';
import type { IssueRecord } from '../core/types';
import { AC_MATCH_SIMILARITY } from '../shared/config/defaults';
import { getChangeImpact, linkedKeys, withoutHidden } from './get-change-impact';

/** The live PAY-102 issue, matching the stored v3 so the panel does not record a new version. */
const PAY_102_ISSUE: IssueData = {
  id: '10102',
  key: 'PAY-102',
  projectKey: 'PAY',
  status: 'QA Approved',
  issueType: 'Story',
  tracked: {
    summary: 'Implement payment transaction limit',
    description: 'Maximum transaction amount is ₹50,000. Premium customers are exempt.',
  },
  fixVersions: [{ name: '2.4', released: false }],
  links: [],
  subtasks: [],
};

function storedPay102(): IssueRecord {
  const r = pay102Assessed();
  const latest = r.versions[r.versions.length - 1]!;
  latest.hash = snapshot(
    normaliseFields(PAY_102_ISSUE.tracked),
    undefined,
    AC_MATCH_SIMILARITY,
  ).hash;
  return r;
}

let jira: FakeJira;
let records: RecordStore;
let kv: MemoryStore;
const log: string[] = [];

const deps = (visibility: IssueVisibilityPort) => ({
  jira,
  records,
  config: createConfigStore(kv),
  now: () => '2026-12-16T10:00:00Z',
  newId: () => 'id',
  log: (m: string) => log.push(m),
  visibility,
});

beforeEach(async () => {
  kv = new MemoryStore();
  jira = new FakeJira();
  jira.put(PAY_102_ISSUE);
  records = createRecordStore(kv);
  await records.save(storedPay102());
  log.length = 0;
});

describe('linkedKeys', () => {
  it('lists every linked issue in the impact set and the echoes once', () => {
    expect(linkedKeys(pay102Assessed().assessment)).toEqual([
      'PAY-110',
      'PAY-111',
      'PAY-112',
      'PAY-103',
      'PAY-104',
      'PAY-130',
    ]);
  });
});

describe('withoutHidden', () => {
  it('keeps files and pages, drops issues the user cannot see', () => {
    const visible = new Set(['PAY-111', 'PAY-112', 'PAY-103', 'PAY-104']);
    const { record, hidden } = withoutHidden(pay102Assessed(), visible);
    const a = record.assessment!;
    expect(a.impact.map((i) => i.key ?? i.path ?? i.title)).toEqual([
      'PAY-111',
      'PAY-112',
      'PAY-103',
      'PAY-104',
      'Payment limits spec',
      'src/payment/LimitValidator.java',
      'web/checkout/limit.ts',
    ]);
    expect(a.echoes.map((e) => e.key ?? e.title)).toEqual(['Payment limits spec']);
    expect(hidden).toBe(2);
  });
});

describe('getChangeImpact', () => {
  it('a user without access to PAY-110 does not see it in the impact list (T-0801)', async () => {
    const visibility = new FakeVisibility(new Set(['PAY-111', 'PAY-112', 'PAY-103', 'PAY-104']));
    const out = await getChangeImpact(deps(visibility), '10102');
    const keys = out.record.assessment!.impact.map((i) => i.key);
    expect(keys).not.toContain('PAY-110');
    expect(keys).toContain('PAY-111');
    expect(out.hidden).toBe(2);
    expect(visibility.calls).toBe(1);
  });

  it('shows everything to a user who can see every linked issue', async () => {
    const out = await getChangeImpact(deps(new FakeVisibility()), '10102');
    expect(out.hidden).toBe(0);
    expect(out.record.assessment!.impact).toHaveLength(8);
    expect(out.record.assessment!.score).toBe(94);
  });

  it('fails closed: when the check fails, no linked issue is shown', async () => {
    const failing: IssueVisibilityPort = {
      visibleKeys: async () => {
        throw new Error('Jira 500');
      },
    };
    const out = await getChangeImpact(deps(failing), '10102');
    expect(out.record.assessment!.impact.every((i) => i.key === undefined)).toBe(true);
    expect(log.join()).toContain('visibility check failed');
  });

  it('does not store the filtered view', async () => {
    await getChangeImpact(deps(new FakeVisibility(new Set())), '10102');
    const stored = await records.load('PAY', '10102');
    expect(stored!.assessment!.impact).toHaveLength(8);
  });
});
