import { beforeEach, describe, expect, it } from 'vitest';
import { FakeJiraSearch, type SearchedIssue } from '../adapters/jira/search';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore, type RecordStore } from '../adapters/storage/records';
import { emptyRecord } from '../core/record';
import type { Evidence, IssueRecord, Version } from '../core/types';
import { propagateEpicChange, type HierarchyDeps } from './propagate-epic-change';

const NOW = '2026-12-17T10:00:00Z';

const version = (v: number, material: boolean, capturedAt: string): Version => ({
  v,
  hash: `h${v}`,
  capturedAt,
  by: 'po',
  coalescedSaves: 1,
  diffFromPrevious:
    v === 1 ? [] : [{ field: 'description', class: material ? 'material' : 'editorial' }],
});

const epic = (material = true): IssueRecord => ({
  ...emptyRecord({ issueId: '10001', issueKey: 'PAY-1', projectKey: 'PAY' }),
  versions: [
    version(1, false, '2026-12-15T09:00:00Z'),
    version(2, material, '2026-12-17T09:00:00Z'),
  ],
});

const qa = (at: string): Evidence => ({
  id: 'qa-1',
  kind: 'qa',
  by: 'qa-user',
  at,
  version: 1,
  codeBaseline: { shas: [], prs: [] },
  source: 'button',
  state: 'valid',
});

const child = (id: string, key: string, evidence: Evidence[]): IssueRecord => ({
  ...emptyRecord({ issueId: id, issueKey: key, projectKey: 'PAY' }),
  versions: [version(1, false, '2026-12-15T09:00:00Z')],
  evidence,
});

const hit = (id: string, key: string): SearchedIssue => ({
  id,
  key,
  summary: key,
  status: 'QA Approved',
  fixVersions: [],
});

let records: RecordStore;
let search: FakeJiraSearch;
let deps: HierarchyDeps;

beforeEach(async () => {
  records = createRecordStore(new MemoryStore());
  search = new FakeJiraSearch([
    hit('10002', 'PAY-2'),
    hit('10003', 'PAY-3'),
    hit('10004', 'PAY-4'),
  ]);
  deps = { search, records, now: () => NOW };
  await records.save(child('10002', 'PAY-2', [qa('2026-12-16T09:00:00Z')]));
  // PAY-3: signed off after the epic changed. PAY-4: not tracked.
  await records.save(child('10003', 'PAY-3', [qa('2026-12-17T09:30:00Z')]));
});

describe('propagateEpicChange (T-0506)', () => {
  it("marks children's earlier sign-offs possibly stale, with a history entry", async () => {
    const r = await propagateEpicChange(deps, epic(), 'Epic');
    expect(r).toEqual({ marked: ['PAY-2'], children: 3 });
    expect(search.queries).toEqual(['parent = "PAY-1"']);
    const pay2 = await records.load('PAY', '10002');
    expect(pay2!.evidence[0]).toMatchObject({ state: 'possibly-stale', staleCause: 'requirement' });
    expect(pay2!.audit.at(-1)).toEqual({
      at: NOW,
      type: 'stale',
      detail: 'QA sign-off may be out of date: epic PAY-1 changed (v2)',
    });
    expect((await records.load('PAY', '10003'))!.evidence[0]!.state).toBe('valid');
  });

  it('is idempotent: the same epic version marks nothing the second time', async () => {
    await propagateEpicChange(deps, epic(), 'Epic');
    const before = await records.load('PAY', '10002');
    expect(await propagateEpicChange(deps, epic(), 'Epic')).toEqual({ marked: [], children: 3 });
    expect(await records.load('PAY', '10002')).toEqual(before);
  });

  it('does nothing for a story, or for an editorial epic change', async () => {
    expect(await propagateEpicChange(deps, epic(), 'Story')).toEqual({ marked: [], children: 0 });
    expect(await propagateEpicChange(deps, epic(false), 'Epic')).toEqual({
      marked: [],
      children: 0,
    });
    expect(search.queries).toEqual([]);
  });

  it('falls back to Epic Link when the parent search fails', async () => {
    let calls = 0;
    const flaky: FakeJiraSearch = Object.assign(Object.create(search), {
      async search(jql: string, max: number) {
        if (calls++ === 0) throw new Error('400 parent not supported');
        return search.search(jql, max);
      },
    });
    const r = await propagateEpicChange({ ...deps, search: flaky }, epic(), 'Epic');
    expect(r.marked).toEqual(['PAY-2']);
    expect(search.queries).toEqual(['"Epic Link" = "PAY-1"']);
  });
});
