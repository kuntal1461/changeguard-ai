import { beforeEach, describe, expect, it } from 'vitest';
import { FakeJira, FakeJiraSearch } from '../adapters/jira/fake';
import type { IssueData } from '../adapters/jira/issues';
import { createConfigStore } from '../adapters/storage/config';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore } from '../adapters/storage/records';
import type { TrackingDeps } from './deps';
import { recordRequirementChange } from './record-requirement-change';

const adf = (text: string) => ({
  type: 'doc',
  version: 1,
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

function payIssue(description: string, status = 'In Progress'): IssueData {
  return {
    id: '10102',
    key: 'PAY-102',
    projectKey: 'PAY',
    status,
    issueType: 'Story',
    tracked: {
      summary: 'Implement payment transaction limit',
      description: adf(description),
      acceptanceCriteria: undefined,
      components: [],
      fixVersions: [{ name: '2.4' }],
      priority: { name: 'High' },
      labels: [],
    },
    fixVersions: [{ name: '2.4', released: false }],
    links: [
      { key: 'PAY-110', issueType: 'Test', relation: 'is tested by' },
      { key: 'PAY-104', issueType: 'Story', relation: 'blocks' },
    ],
    subtasks: [{ key: 'PAY-103', title: 'Backend validation' }],
  };
}

/** A status change as the event carries it; Jira also adds it to the issue's history. */
const statusChange = (from: string, to: string, author = 'qa') => {
  const items = [{ field: 'status', fieldId: 'status', fromString: from, toString: to }];
  const id = jira.addHistory('10102', { created: at(clock), author, items });
  return { id, items };
};

let clock: number;
let kv: MemoryStore;
let jira: FakeJira;
let deps: TrackingDeps;
const at = (minutes: number) =>
  new Date(Date.parse('2026-12-15T10:00:00Z') + minutes * 60_000).toISOString();

beforeEach(() => {
  clock = 0;
  kv = new MemoryStore();
  jira = new FakeJira();
  let n = 0;
  deps = {
    jira,
    records: createRecordStore(kv),
    config: createConfigStore(kv),
    now: () => at(clock),
    newId: () => `ev-${++n}`,
  };
});

describe('recordRequirementChange', () => {
  it('records v1 on first sight, finds the AC field and writes the issue property', async () => {
    jira.put(payIssue('Maximum transaction amount is ₹1,00,000.'));
    const { record, outcome } = await recordRequirementChange(deps, {
      issueId: '10102',
      actor: 'po',
    });
    expect(outcome).toBe('first-version');
    expect(record.versions.map((v) => v.v)).toEqual([1]);
    expect(await deps.config.getGlobal()).toMatchObject({ acFieldId: 'customfield_10050' });
    expect(jira.properties.get('10102')).toMatchObject({ stale: 'false', risk: 0 });
    expect(record.audit[0]).toMatchObject({ type: 'version', detail: 'v1 first seen' });
  });

  it('merges three edits by the same person within 2 minutes into one version', async () => {
    jira.put(payIssue('v1 text'));
    await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
    clock = 30;
    for (const [i, text] of [
      'Limit is 50,000',
      'Limit is 50,000.',
      'Limit is 50,000. Premium exempt.',
    ].entries()) {
      clock = 30 + i;
      jira.put(payIssue(text));
      await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
    }
    const record = (await deps.records.load('PAY', '10102'))!;
    expect(record.versions.map((v) => [v.v, v.coalescedSaves])).toEqual([
      [1, 1],
      [2, 3],
    ]);
    expect(record.audit.at(-1)?.detail).toBe('v2 updated (3 saves merged)');
  });

  it('does not create a version when only the status or assignee changed', async () => {
    jira.put(payIssue('Same text'));
    await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
    clock = 60;
    jira.put(payIssue('Same text', 'In QA'));
    const { record, outcome } = await recordRequirementChange(deps, {
      issueId: '10102',
      actor: 'qa',
      changelog: statusChange('In Progress', 'In QA'),
    });
    expect(outcome).toBe('reassessed');
    expect(record.versions).toHaveLength(1);
  });

  it('records QA evidence with version and code baseline when moved to QA Approved', async () => {
    jira.put(payIssue('Maximum transaction amount is ₹1,00,000.'));
    await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
    const stored = (await deps.records.load('PAY', '10102'))!;
    await deps.records.save({
      ...stored,
      code: {
        ...stored.code,
        prs: [{ id: 41, title: 'PAY-102 limit', state: 'OPEN', headSha: 'a1b2c3' }],
      },
    });

    clock = 60;
    jira.put(payIssue('Maximum transaction amount is ₹1,00,000.', 'QA Approved'));
    const { record, outcome } = await recordRequirementChange(deps, {
      issueId: '10102',
      actor: 'qa',
      changelog: statusChange('In QA', 'QA Approved'),
    });
    expect(outcome).toBe('evidence-only');
    expect(record.evidence).toEqual([
      {
        id: 'ev-1',
        kind: 'qa',
        by: 'qa',
        at: at(60),
        version: 1,
        codeBaseline: { shas: [], prs: [{ id: 41, headSha: 'a1b2c3' }] },
        source: 'status:QA Approved',
        historyId: '1',
        state: 'valid',
      },
    ]);
    expect(record.audit.at(-1)?.detail).toBe('QA sign-off recorded on v1 (status: QA Approved)');
  });

  it('marks QA evidence stale after a material edit and indexes the issue as stale', async () => {
    jira.put(payIssue('Maximum transaction amount is ₹1,00,000.', 'QA Approved'));
    await recordRequirementChange(deps, {
      issueId: '10102',
      actor: 'qa',
      changelog: statusChange('In QA', 'QA Approved'),
    });
    clock = 24 * 60;
    jira.put(
      payIssue(
        'Maximum transaction amount is ₹50,000. Premium customers are exempt.',
        'QA Approved',
      ),
    );
    const { record, outcome } = await recordRequirementChange(deps, {
      issueId: '10102',
      actor: 'po',
    });

    expect(outcome).toBe('new-version');
    expect(record.versions.at(-1)!.diffFromPrevious[0]).toMatchObject({
      field: 'description',
      class: 'material',
      conditions: ['+exempt'],
    });
    expect(record.evidence[0]).toMatchObject({ state: 'stale', staleCause: 'requirement' });
    expect(record.assessment!.rules.map((r) => r.id)).toEqual(['R1', 'R4', 'R5', 'R7', 'R8', 'R9']);
    expect(record.assessment!.impact.map((i) => i.key ?? i.path)).toEqual([
      'PAY-110',
      'PAY-103',
      'PAY-104',
    ]);
    expect(jira.properties.get('10102')).toMatchObject({
      stale: 'true',
      staleRoles: ['QA'],
      drift: ['requirement'],
    });
    expect(record.audit.map((a) => a.type)).toContain('stale');
  });

  it('keeps evidence valid after a typo fix and does not rewrite an unchanged property', async () => {
    jira.put(payIssue('Show the dialy limit on the transfer screen.', 'QA Approved'));
    await recordRequirementChange(deps, {
      issueId: '10102',
      actor: 'qa',
      changelog: statusChange('In QA', 'QA Approved'),
    });
    const writes = jira.propertyWrites;
    clock = 60;
    jira.put(payIssue('Show the daily limit on the transfer screen.', 'QA Approved'));
    const { record } = await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
    expect(record.versions).toHaveLength(2);
    expect(record.evidence[0]!.state).toBe('valid');
    expect(jira.propertyWrites).toBe(writes);
  });

  it('does not coalesce into a version that has evidence', async () => {
    jira.put(payIssue('A', 'QA Approved'));
    await recordRequirementChange(deps, {
      issueId: '10102',
      actor: 'po',
      changelog: statusChange('In QA', 'QA Approved'),
    });
    clock = 2;
    jira.put(payIssue('A and B', 'QA Approved'));
    const { record } = await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
    expect(record.versions.map((v) => v.v)).toEqual([1, 2]);
  });

  describe('reads edits and sign-offs in Jira order (live PAY-1 bug)', () => {
    const description = (id: string, author = 'po') =>
      jira.addHistory('10102', {
        created: at(clock),
        author,
        items: [{ field: 'description', fieldId: 'description' }],
      });
    const approve = (author = 'qa') =>
      jira.addHistory('10102', {
        created: at(clock),
        author,
        items: [
          { field: 'status', fieldId: 'status', fromString: 'In QA', toString: 'QA Approved' },
        ],
      });

    beforeEach(async () => {
      // The panel sees the issue first: no editor known, no history yet.
      jira.put(payIssue('Maximum transaction amount is ₹1,00,000.'));
      await recordRequirementChange(deps, { issueId: '10102' });
    });

    it('marks the sign-off stale when the trigger for the first edit runs after everything', async () => {
      clock = 1;
      description('1');
      jira.put(payIssue('Maximum transaction amount is ₹1,00,000. Applies to UPI.'));
      clock = 2;
      approve();
      clock = 3;
      description('3');
      jira.put(payIssue('Maximum transaction amount is ₹50,000. Applies to UPI.', 'QA Approved'));

      // One late trigger sees all three changes at once.
      clock = 4;
      const { record } = await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
      expect(record.versions.map((v) => v.v)).toEqual([1, 2]);
      expect(record.evidence[0]).toMatchObject({
        kind: 'qa',
        by: 'qa',
        at: at(2),
        version: 1,
        state: 'stale',
      });
      expect(jira.properties.get('10102')).toMatchObject({ stale: 'true', staleRoles: ['QA'] });

      // The later triggers for the same changes find nothing new and add nothing.
      for (let i = 0; i < 2; i++) {
        const again = await recordRequirementChange(deps, { issueId: '10102', actor: 'qa' });
        expect(again.outcome).toBe('reassessed');
        expect(again.record.evidence).toHaveLength(1);
      }
    });

    it('marks the sign-off stale when each trigger runs on time', async () => {
      clock = 1;
      description('1');
      jira.put(payIssue('Maximum transaction amount is ₹1,00,000. Applies to UPI.'));
      expect((await recordRequirementChange(deps, { issueId: '10102', actor: 'po' })).outcome).toBe(
        'new-version',
      );
      clock = 2;
      jira.put(payIssue('Maximum transaction amount is ₹1,00,000. Applies to UPI.', 'QA Approved'));
      expect(
        (
          await recordRequirementChange(deps, {
            issueId: '10102',
            actor: 'qa',
            changelog: statusChange('In QA', 'QA Approved'),
          })
        ).outcome,
      ).toBe('evidence-only');
      clock = 3;
      description('3');
      jira.put(payIssue('Maximum transaction amount is ₹50,000. Applies to UPI.', 'QA Approved'));
      const { record, outcome } = await recordRequirementChange(deps, {
        issueId: '10102',
        actor: 'po',
      });
      expect(outcome).toBe('new-version');
      expect(record.versions.map((v) => v.v)).toEqual([1, 2, 3]);
      expect(record.evidence[0]).toMatchObject({ version: 2, state: 'stale' });
    });

    it('does not merge an edit into the version the panel recorded without an editor', async () => {
      clock = 1;
      description('1');
      jira.put(payIssue('Maximum transaction amount is ₹2,00,000.'));
      const { record } = await recordRequirementChange(deps, { issueId: '10102' });
      expect(record.versions.map((v) => [v.v, v.by])).toEqual([
        [1, 'unknown'],
        [2, 'po'],
      ]);
    });
  });

  describe('review fixes: history high-water mark, failed reads, races', () => {
    const descEdit = (minute: number) =>
      jira.addHistory('10102', {
        created: at(minute),
        author: 'po',
        items: [{ field: 'description', fieldId: 'description' }],
      });

    it('on first sight marks only the event entry, so a queued sign-off is still read', async () => {
      const first = descEdit(1);
      const approval = statusChange('In QA', 'QA Approved');
      descEdit(3);
      jira.put(payIssue('Maximum transaction amount is ₹50,000.', 'QA Approved'));
      // The trigger for the first edit runs late and sees the issue for the first time.
      await recordRequirementChange(deps, {
        issueId: '10102',
        actor: 'po',
        changelog: { id: first, items: [{ field: 'description', fieldId: 'description' }] },
      });
      expect((await deps.records.load('PAY', '10102'))!.lastHistoryId).toBe(first);
      // The queued sign-off trigger still finds its entry.
      clock = 5;
      const { record } = await recordRequirementChange(deps, {
        issueId: '10102',
        actor: 'qa',
        changelog: approval,
      });
      expect(record.evidence).toHaveLength(1);
      expect(record.evidence[0]).toMatchObject({ kind: 'qa', historyId: approval.id });
    });

    it('throws (so the trigger retries) when history cannot be read for a tracked issue', async () => {
      jira.put(payIssue('A'));
      await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
      jira.getChangelog = async () => {
        throw new Error('503');
      };
      await expect(
        recordRequirementChange(deps, {
          issueId: '10102',
          actor: 'qa',
          changelog: statusChange('In QA', 'QA Approved'),
        }),
      ).rejects.toThrow('503');
    });

    it('treats a sign-off as edited after when an edit lands between the two reads', async () => {
      jira.put(payIssue('Maximum transaction amount is ₹1,00,000.'));
      await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
      clock = 30;
      const approval = statusChange('In QA', 'QA Approved');
      const read = jira.getChangelog.bind(jira);
      let calls = 0;
      jira.getChangelog = async (id: string) => {
        const result = await read(id);
        if (++calls === 1) {
          // The edit lands after the first read, before the fields are read.
          descEdit(31);
          jira.put(payIssue('Maximum transaction amount is ₹50,000.', 'QA Approved'));
        }
        return result;
      };
      const { record } = await recordRequirementChange(deps, {
        issueId: '10102',
        actor: 'qa',
        changelog: approval,
      });
      expect(record.evidence[0]).toMatchObject({ version: 1, state: 'stale' });
      expect(record.versions.map((v) => v.v)).toEqual([1, 2]);
    });
  });

  describe('epic changes (T-0506)', () => {
    const epicIssue = (description: string): IssueData => ({
      ...payIssue(description),
      id: '10001',
      key: 'PAY-1',
      issueType: 'Epic',
      links: [],
      subtasks: [],
    });

    it("marks a child's sign-off possibly stale after a material epic edit, once", async () => {
      const search = new FakeJiraSearch([
        { id: '10102', key: 'PAY-102', summary: 'child', status: 'QA Approved', fixVersions: [] },
      ]);
      const app: TrackingDeps = { ...deps, hierarchy: { search } };
      // The child is approved on v1.
      jira.put(payIssue('Maximum transaction amount is ₹1,00,000.'));
      await recordRequirementChange(app, { issueId: '10102', actor: 'po' });
      clock = 5;
      await recordRequirementChange(app, {
        issueId: '10102',
        actor: 'qa',
        changelog: statusChange('In QA', 'QA Approved'),
      });
      // The epic is first seen (nothing to propagate), then changes materially.
      clock = 10;
      jira.put(epicIssue('All UPI payments are capped at ₹1,00,000.'));
      await recordRequirementChange(app, { issueId: '10001', actor: 'po' });
      expect(search.queries).toEqual([]);
      clock = 20;
      jira.put(epicIssue('All UPI payments are capped at ₹50,000.'));
      const { outcome } = await recordRequirementChange(app, { issueId: '10001', actor: 'po' });
      expect(outcome).toBe('new-version');
      expect(search.queries).toEqual(['parent = "PAY-1"']);
      const child = await deps.records.load('PAY', '10102');
      expect(child!.evidence[0]).toMatchObject({ kind: 'qa', state: 'possibly-stale' });
      expect(child!.audit.at(-1)!.detail).toBe(
        'QA sign-off may be out of date: epic PAY-1 changed (v2)',
      );
      // A repeat of the same event marks nothing new.
      const auditLength = child!.audit.length;
      await recordRequirementChange(app, { issueId: '10001', actor: 'po' });
      expect((await deps.records.load('PAY', '10102'))!.audit).toHaveLength(auditLength);
    });

    it('never searches for children without the hierarchy port (panel path)', async () => {
      jira.put(epicIssue('All UPI payments are capped at ₹1,00,000.'));
      await recordRequirementChange(deps, { issueId: '10001', actor: 'po' });
      clock = 20;
      jira.put(epicIssue('All UPI payments are capped at ₹50,000.'));
      const { outcome } = await recordRequirementChange(deps, { issueId: '10001', actor: 'po' });
      expect(outcome).toBe('new-version');
    });
  });
});

describe('engine follow-ups (L1, L4, L5, L6)', () => {
  const descEdit = (minute: number, author = 'po') =>
    jira.addHistory('10102', {
      created: at(minute),
      author,
      items: [{ field: 'description', fieldId: 'description' }],
    });

  beforeEach(async () => {
    jira.put(payIssue('Maximum transaction amount is ₹1,00,000.'));
    await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
  });

  it('L6: a version takes the time of the edit in Jira, not the time the trigger ran', async () => {
    clock = 20;
    descEdit(20);
    jira.put(payIssue('Maximum transaction amount is ₹50,000.'));
    clock = 27;
    const { record } = await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
    expect(record.versions.map((v) => [v.v, v.capturedAt])).toEqual([
      [1, at(0)],
      [2, at(20)],
    ]);
  });

  it('L4: a status change handled in an earlier run still ends the merge window', async () => {
    clock = 20;
    descEdit(20);
    jira.put(payIssue('Maximum transaction amount is ₹50,000.'));
    await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
    clock = 21;
    jira.put(payIssue('Maximum transaction amount is ₹50,000.', 'In QA'));
    const moved = await recordRequirementChange(deps, {
      issueId: '10102',
      actor: 'po',
      changelog: statusChange('In Progress', 'In QA', 'po'),
    });
    expect(moved.outcome).toBe('reassessed');
    clock = 22;
    descEdit(22);
    jira.put(payIssue('Maximum transaction amount is ₹40,000.', 'In QA'));
    const { record, outcome } = await recordRequirementChange(deps, {
      issueId: '10102',
      actor: 'po',
    });
    expect(outcome).toBe('new-version');
    expect(record.versions.map((v) => v.v)).toEqual([1, 2, 3]);
  });

  it('L4: without a status change, the same editor still merges across runs', async () => {
    clock = 20;
    descEdit(20);
    jira.put(payIssue('Maximum transaction amount is ₹50,000.'));
    await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
    clock = 22;
    descEdit(22);
    jira.put(payIssue('Maximum transaction amount is ₹40,000.'));
    const { outcome } = await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
    expect(outcome).toBe('coalesced');
  });

  it('L1: when older history could not be read, it notes it and does not merge', async () => {
    clock = 20;
    descEdit(20);
    jira.put(payIssue('Maximum transaction amount is ₹50,000.'));
    await recordRequirementChange(deps, { issueId: '10102', actor: 'po' });
    const read = jira.getChangelog.bind(jira);
    // The page cap was hit: only the newest entry was read, not back to the stored mark.
    jira.getChangelog = async (id: string, after?: string) => ({
      histories: (await read(id, after)).histories.slice(-1),
      fromStart: false,
      complete: false,
    });
    clock = 22;
    descEdit(22);
    jira.put(payIssue('Maximum transaction amount is ₹40,000.'));
    const { record, outcome } = await recordRequirementChange(deps, {
      issueId: '10102',
      actor: 'po',
    });
    expect(outcome).toBe('new-version');
    expect(record.audit.some((a) => a.detail.includes('could not be read'))).toBe(true);
  });

  it('L5: a late sign-off covers the code as it was when it was given', async () => {
    const stored = (await deps.records.load('PAY', '10102'))!;
    const push = (sha: string, minute: number, type: 'push' | 'pr-opened' | 'pr-updated') => ({
      at: at(minute),
      type,
      sha,
      branch: 'PAY-102-limit',
      ...(type === 'push' ? {} : { prId: 41 }),
      class: 'material' as const,
      highRisk: false,
    });
    await deps.records.save({
      ...stored,
      code: {
        ...stored.code,
        prs: [{ id: 41, title: 'PAY-102 limit', state: 'OPEN', headSha: 'p2' }],
        events: [
          push('p1', 1, 'push'),
          push('p1', 1, 'pr-opened'),
          push('p2', 5, 'push'),
          push('p2', 5, 'pr-updated'),
        ],
      },
    });
    clock = 3;
    jira.put(payIssue('Maximum transaction amount is ₹1,00,000.', 'QA Approved'));
    const approval = statusChange('In QA', 'QA Approved');
    // The trigger runs after the push at minute 5.
    clock = 6;
    const { record } = await recordRequirementChange(deps, {
      issueId: '10102',
      actor: 'qa',
      changelog: approval,
    });
    expect(record.evidence[0]).toMatchObject({
      at: at(3),
      codeBaseline: { shas: ['p1'], prs: [{ id: 41, headSha: 'p1' }] },
      state: 'stale',
    });
  });
  it('L5: a commit authored before a late sign-off but pushed after it counts as new code', async () => {
    const stored = (await deps.records.load('PAY', '10102'))!;
    const commit = (sha: string, minute: number) => ({
      at: at(minute),
      type: 'push' as const,
      sha,
      branch: 'PAY-102-limit',
      class: 'material' as const,
      highRisk: false,
    });
    await deps.records.save({
      ...stored,
      code: {
        ...stored.code,
        // "late" was authored at minute 2, before the sign-off at minute 3, but its push
        // reached ChangeGuard at minute 5, after it.
        events: [commit('old', -3 * 24 * 60), commit('late', 2)],
        lastSyncedAt: at(5),
      },
    });
    clock = 3;
    jira.put(payIssue('Maximum transaction amount is ₹1,00,000.', 'QA Approved'));
    const approval = statusChange('In QA', 'QA Approved');
    clock = 6;
    const { record } = await recordRequirementChange(deps, {
      issueId: '10102',
      actor: 'qa',
      changelog: approval,
    });
    expect(record.evidence[0]).toMatchObject({ at: at(3), codeBaseline: { shas: ['old'] } });
    expect(record.evidence[0]!.state).not.toBe('valid');
  });
});
