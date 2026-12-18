import { beforeEach, describe, expect, it } from 'vitest';
import { pay102Assessed } from '../../test/fixtures/records';
import { FakeJira } from '../adapters/jira/fake';
import { FakeConfluencePages } from '../adapters/confluence/fake';
import type { IssueData } from '../adapters/jira/issues';
import { FakeVisibility, type IssueVisibilityPort } from '../adapters/jira/visibility';
import { createConfigStore } from '../adapters/storage/config';
import { createDesignStore } from '../adapters/storage/design-docs';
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
    expect(a.rules.find((r) => r.id === 'R7')?.reason).not.toContain('PAY-110');
    expect(a.rules.find((r) => r.id === 'R11')?.reason).not.toContain('PAY-130');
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

  it('rechecks stored Confluence page visibility and removes restricted citations', async () => {
    const stored = storedPay102();
    const assessment = stored.assessment!;
    const page = assessment.impact.find((i) => i.kind === 'page')!;
    page.pageId = '9001';
    const echo = assessment.echoes.find((e) => e.kind === 'page')!;
    echo.pageId = '9001';
    await records.save(stored);
    const pages = new FakeConfluencePages();
    const withPages = {
      ...deps(new FakeVisibility()),
      design: { store: createDesignStore(kv), pages },
    };
    const restricted = await getChangeImpact(withPages, '10102');
    expect(restricted.record.assessment!.impact).not.toContainEqual(page);
    expect(restricted.record.assessment!.echoes).not.toContainEqual(echo);
    expect(restricted.record.assessment!.rules.find((r) => r.id === 'R11')?.reason).not.toContain(
      'Payment limits spec',
    );
    expect(restricted.record.assessment!.score).toBe(94);
    expect(pages.reads).toBe(1);
    pages.put({
      pageId: '9001',
      title: 'Payment limits spec',
      version: 1,
      at: '2026-12-16T09:00:00Z',
    });
    const allowed = await getChangeImpact(withPages, '10102');
    expect(allowed.record.assessment!.impact).toContainEqual(page);
    expect(allowed.record.assessment!.echoes).toContainEqual(echo);
    expect(allowed.record.assessment!.score).toBe(94);
  });
});
