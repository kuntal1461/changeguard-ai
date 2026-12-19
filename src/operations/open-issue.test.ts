import { beforeEach, describe, expect, it } from 'vitest';
import { FakeJira } from '../adapters/jira/fake';
import type { IssueData } from '../adapters/jira/issues';
import { createConfigStore } from '../adapters/storage/config';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore } from '../adapters/storage/records';
import type { TrackingDeps } from './deps';
import { openIssue, currentRecord } from './open-issue';
import { createCodeConnectionStore } from '../adapters/storage/code-connection';

const issue = (description: string): IssueData => ({
  id: '1',
  key: 'PAY-1',
  projectKey: 'PAY',
  status: 'To Do',
  issueType: 'Story',
  tracked: { summary: 'Test ChangeGuard', description },
  fixVersions: [],
  links: [],
  subtasks: [],
});

let jira: FakeJira;
let deps: TrackingDeps;
let now = '2026-12-16T10:00:00Z';

beforeEach(() => {
  now = '2026-12-16T10:00:00Z';
  const kv = new MemoryStore();
  jira = new FakeJira();
  deps = {
    jira,
    records: createRecordStore(kv),
    config: createConfigStore(kv),
    now: () => now,
    newId: () => 'id',
    log: () => {},
  };
});

describe('openIssue', () => {
  it('records v1 for an issue created before install ("v1, first seen …")', async () => {
    jira.put(issue('Old text'));
    expect(await openIssue(deps, '1')).toMatchObject({
      issueKey: 'PAY-1',
      version: 1,
      firstSeenAt: now,
      score: 0,
      staleRoles: [],
    });
  });

  it('does not add a version when nothing changed', async () => {
    jira.put(issue('Old text'));
    await openIssue(deps, '1');
    now = '2026-12-16T12:00:00Z';
    expect((await openIssue(deps, '1')).version).toBe(1);
  });

  it('repairs an existing issue property written before the QA-specific index', async () => {
    jira.put(issue('Old text'));
    await openIssue(deps, '1');
    const { stale, risk, band, staleRoles, drift } = jira.properties.get('1')!;
    jira.properties.set('1', { stale, risk, band, staleRoles, drift });
    const writes = jira.propertyWrites;
    expect((await openIssue(deps, '1')).version).toBe(1);
    expect(jira.properties.get('1')).toMatchObject({ qaCodeStale: 'false' });
    expect(jira.propertyWrites).toBe(writes + 1);
    await openIssue(deps, '1');
    expect(jira.propertyWrites).toBe(writes + 1);
  });

  it('catches up when an edit was missed', async () => {
    jira.put(issue('Old text'));
    await openIssue(deps, '1');
    now = '2026-12-16T12:00:00Z';
    jira.put(issue('New text, edited while the trigger was down'));
    expect(await openIssue(deps, '1')).toMatchObject({
      version: 2,
      firstSeenAt: '2026-12-16T10:00:00Z',
      versionAt: now,
    });
  });

  it('still answers when the viewer cannot write the issue property', async () => {
    jira.put(issue('Old text'));
    jira.setProperty = async () => {
      throw new Error('403');
    };
    expect((await openIssue(deps, '1')).version).toBe(1);
  });

  it('re-assesses on open when the likely code areas changed (T-1303)', async () => {
    const store = createCodeConnectionStore(new MemoryStore());
    deps = { ...deps, codeConnection: store };
    jira.put({
      ...issue('Check the limit page.'),
      tracked: {
        summary: 'Area',
        description: 'Check the limit page.',
        components: [{ name: 'Payments' }],
      },
    } as IssueData);
    const first = await currentRecord(deps, '1');
    expect(first.assessment?.impact ?? []).toEqual([]);
    await store.saveAreas('PAY', { Payments: { 'payment-service/src/payment/': 2 } });
    const again = await currentRecord(deps, '1');
    expect(again.assessment?.impact).toContainEqual({
      kind: 'file',
      path: 'payment-service/src/payment/',
      action: 'Check',
    });
  });
});
