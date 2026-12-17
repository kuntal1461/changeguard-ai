import { beforeEach, describe, expect, it } from 'vitest';
import { disabledConfluenceSearch, FakeConfluenceSearch } from '../adapters/confluence/cql';
import { FakeJira } from '../adapters/jira/fake';
import type { IssueData } from '../adapters/jira/issues';
import { FakeJiraTextSearch, type TextHit } from '../adapters/jira/text-search';
import { FakeEchoQueue } from '../adapters/queue/echo-queue';
import { createConfigStore } from '../adapters/storage/config';
import { createEchoScanLog } from '../adapters/storage/echo-scans';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore } from '../adapters/storage/records';
import { recordRequirementChange } from './record-requirement-change';
import { ECHO_BUDGET_MS, scanEchoes, type EchoScanDeps } from './scan-echoes';

const adf = (text: string) => ({
  type: 'doc',
  version: 1,
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

const OLD = 'Maximum transaction amount is ₹1,00,000. Applies to UPI payments.';
const NEW = 'Maximum transaction amount is ₹50,000. Applies to UPI payments.';

function pay2(description: string, status: string): IssueData {
  return {
    id: '10002',
    key: 'PAY-2',
    projectKey: 'PAY',
    status,
    issueType: 'Story',
    tracked: { summary: 'Payment limit', description: adf(description) },
    fixVersions: [],
    links: [],
    subtasks: [],
  };
}

const HITS: TextHit[] = [
  {
    id: '10130',
    key: 'PAY-130',
    summary: 'Checkout limit message',
    text: 'Checkout limit message\nShow an error above ₹1,00,000.',
  },
  { id: '10131', key: 'PAY-131', summary: 'Daily cap', text: 'Daily cap\nCap is 100000 per day' },
  { id: '10002', key: 'PAY-2', summary: 'Payment limit', text: OLD },
  // Jira matched loosely, but the number is not the removed one: dropped.
  { id: '10140', key: 'PAY-140', summary: 'Other', text: 'Other\nUp to 1,00,0000 items' },
];

let clock: number;
let kv: MemoryStore;
let jira: FakeJira;
let queue: FakeEchoQueue;
let textSearch: FakeJiraTextSearch;
let deps: EchoScanDeps;
const at = (seconds: number) =>
  new Date(Date.parse('2026-12-15T10:00:00Z') + seconds * 1000).toISOString();

/** v1 first seen, QA approves v1, then the product owner lowers the limit (v2). */
async function lowerTheLimit() {
  jira.put(pay2(OLD, 'In Progress'));
  await recordRequirementChange(deps, { issueId: '10002', actor: 'po' });
  clock = 300;
  const items = [
    { field: 'status', fieldId: 'status', fromString: 'In Progress', toString: 'QA Approved' },
  ];
  const id = jira.addHistory('10002', { created: at(clock), author: 'qa', items });
  jira.put(pay2(OLD, 'QA Approved'));
  await recordRequirementChange(deps, { issueId: '10002', actor: 'qa', changelog: { id, items } });
  clock = 3600;
  const edit = [{ field: 'description', fieldId: 'description', fromString: '', toString: '' }];
  const editId = jira.addHistory('10002', { created: at(clock), author: 'po', items: edit });
  jira.put(pay2(NEW, 'QA Approved'));
  await recordRequirementChange(deps, {
    issueId: '10002',
    actor: 'po',
    changelog: { id: editId, items: edit },
  });
}

beforeEach(() => {
  clock = 0;
  kv = new MemoryStore();
  jira = new FakeJira();
  queue = new FakeEchoQueue();
  textSearch = new FakeJiraTextSearch(HITS);
  let n = 0;
  const scans = createEchoScanLog(kv);
  deps = {
    jira,
    records: createRecordStore(kv),
    config: createConfigStore(kv),
    now: () => at(clock),
    newId: () => `ev-${++n}`,
    echoes: { queue, scans },
    textSearch,
    confluence: disabledConfluenceSearch,
    scans,
  };
});

describe('echo search (T-0703)', () => {
  it('queues one search when a material edit removes a value, and not again for the same version', async () => {
    await lowerTheLimit();
    expect(queue.jobs).toEqual([
      { issueId: '10002', projectKey: 'PAY', version: 2, signature: 'v2:1,00,000' },
    ]);
    clock = 3700;
    await recordRequirementChange(deps, { issueId: '10002', actor: 'po' });
    expect(queue.jobs).toHaveLength(1);
  });

  it('finds other issues still holding the old limit in any form, with the line, and scores R11', async () => {
    await lowerTheLimit();
    const out = await scanEchoes(deps, queue.jobs[0]!);
    expect(out).toEqual({
      status: 'done',
      partial: false,
      echoes: [
        {
          kind: 'issue',
          key: 'PAY-130',
          title: 'Checkout limit message',
          value: '1,00,000',
          line: 'Show an error above ₹1,00,000.',
        },
        {
          kind: 'issue',
          key: 'PAY-131',
          title: 'Daily cap',
          value: '1,00,000',
          line: 'Cap is 100000 per day',
        },
      ],
    });
    expect(textSearch.queries).toEqual([
      'project = "PAY" AND issuekey != "PAY-2" AND (text ~ "\\"1,00,000\\"" OR text ~ "\\"100000\\"" OR text ~ "\\"100,000\\"") ORDER BY updated DESC',
    ]);
    const record = await deps.records.load('PAY', '10002');
    expect(record?.assessment?.echoes.map((e) => e.key)).toEqual(['PAY-130', 'PAY-131']);
    expect(record?.assessment?.rules.find((r) => r.id === 'R11')?.reason).toBe(
      '"1,00,000" still appears in PAY-130 and PAY-131',
    );
    expect(await deps.scans.get('10002')).toMatchObject({
      signature: 'v2:1,00,000',
      state: 'done',
    });

    // Later triggers keep the echoes (the value is still removed) and queue nothing new.
    clock = 4000;
    const again = await recordRequirementChange(deps, { issueId: '10002', actor: 'po' });
    expect(again.record.assessment?.echoes).toHaveLength(2);
    expect(queue.jobs).toHaveLength(1);
  });

  it('adds Confluence pages when that search is switched on', async () => {
    await lowerTheLimit();
    const pages = new FakeConfluenceSearch([
      { pageId: '9001', title: 'Payment limits spec', text: 'Payment limits spec\nCap: 1,00,000' },
    ]);
    const out = await scanEchoes({ ...deps, confluence: pages }, queue.jobs[0]!);
    expect(out.status === 'done' && out.echoes.at(-1)).toEqual({
      kind: 'page',
      pageId: '9001',
      title: 'Payment limits spec',
      value: '1,00,000',
      line: 'Cap: 1,00,000',
    });
    expect(pages.queries[0]).toContain('type = page AND (text ~ "\\"1,00,000\\""');
  });

  it('skips a job for an older version', async () => {
    await lowerTheLimit();
    const out = await scanEchoes(deps, { ...queue.jobs[0]!, version: 1 });
    expect(out).toEqual({ status: 'skipped', reason: 'newer version' });
    expect(textSearch.queries).toEqual([]);
  });

  it('stops starting searches when over its time budget and marks the scan partial', async () => {
    await lowerTheLimit();
    const slow = new FakeJiraTextSearch(HITS);
    const search = slow.search.bind(slow);
    slow.search = async (jql, max) => {
      clock += ECHO_BUDGET_MS / 1000 + 1;
      return search(jql, max);
    };
    const pages = new FakeConfluenceSearch([]);
    const out = await scanEchoes({ ...deps, textSearch: slow, confluence: pages }, queue.jobs[0]!);
    expect(out).toMatchObject({ status: 'done', partial: true });
    expect(pages.queries).toEqual([]);
    expect(await deps.scans.get('10002')).toMatchObject({ state: 'queued' });
  });

  it('keeps going when one search fails', async () => {
    await lowerTheLimit();
    const pages = new FakeConfluenceSearch([]);
    pages.search = async () => {
      throw new Error('Confluence 403');
    };
    const out = await scanEchoes({ ...deps, confluence: pages }, queue.jobs[0]!);
    expect(out).toMatchObject({ status: 'done', partial: true });
    expect(out.status === 'done' && out.echoes).toHaveLength(2);
  });

  it('clears echoes once QA re-approves the new version', async () => {
    await lowerTheLimit();
    await scanEchoes(deps, queue.jobs[0]!);
    clock = 5000;
    const items = [
      { field: 'status', fieldId: 'status', fromString: 'QA Approved', toString: 'In QA' },
    ];
    const back = jira.addHistory('10002', { created: at(clock), author: 'qa', items });
    jira.put(pay2(NEW, 'In QA'));
    await recordRequirementChange(deps, { issueId: '10002', changelog: { id: back, items } });
    clock = 5100;
    const approve = [
      { field: 'status', fieldId: 'status', fromString: 'In QA', toString: 'QA Approved' },
    ];
    const id = jira.addHistory('10002', { created: at(clock), author: 'qa', items: approve });
    jira.put(pay2(NEW, 'QA Approved'));
    const { record } = await recordRequirementChange(deps, {
      issueId: '10002',
      changelog: { id, items: approve },
    });
    expect(record.assessment?.echoes).toEqual([]);
  });
});
