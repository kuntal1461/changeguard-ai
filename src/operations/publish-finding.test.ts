import { beforeEach, describe, expect, it } from 'vitest';
import { pay102Assessed, pay118Current } from '../../test/fixtures/records';
import { FakeAudience } from '../adapters/jira/audience';
import { createGraphPublishStore, type GraphPublishStore } from '../adapters/storage/graph-publish';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore, type RecordStore } from '../adapters/storage/records';
import { FakeGraphConnector } from '../adapters/teamwork-graph/connector';
import type { IssueRecord } from '../core/types';
import { FakeJira } from '../adapters/jira/fake';
import { createConfigStore } from '../adapters/storage/config';
import { DEFAULT_PROJECT_CONFIG } from '../shared/config/defaults';
import { PAY_102_LIVE } from '../../test/fixtures/agent';
import { refreshIssue } from './refresh-issue';
import {
  connectionChanged,
  findingId,
  MAX_PUBLISHED,
  publishFinding,
  reconcileFindings,
  type PublishDeps,
} from './publish-finding';

let kv: MemoryStore;
let store: GraphPublishStore;
let records: RecordStore;
let connector: FakeGraphConnector;
let audience: FakeAudience;
let now: string;
let log: string[];

const deps = (): PublishDeps & { records: RecordStore } => ({
  connector,
  audience,
  store,
  records,
  now: () => now,
  log: (m) => log.push(m),
});

let stale: IssueRecord;

beforeEach(async () => {
  kv = new MemoryStore();
  store = createGraphPublishStore(kv, kv.lister);
  records = createRecordStore(kv);
  connector = new FakeGraphConnector();
  stale = pay102Assessed();
  audience = new FakeAudience(new Map([[stale.issueKey, ['qa-1', 'po-1']]]));
  now = '2026-12-18T10:00:00.000Z';
  log = [];
  await store.setConnection('conn-1');
});

describe('publishFinding', () => {
  it('does nothing until an admin connects the connector', async () => {
    await store.setConnection(undefined);
    expect(await publishFinding(deps(), stale)).toBe('not-connected');
    expect(connector.upserts).toBe(0);
    expect(audience.calls).toBe(0);
  });

  it('publishes a stale finding readable only by people who can open the issue', async () => {
    expect(await publishFinding(deps(), stale)).toBe('published');
    const obj = connector.objects.get(findingId(stale.issueId))!;
    expect(obj.connectionId).toBe('conn-1');
    expect(obj.readers).toEqual(['po-1', 'qa-1']);
    expect(obj.url).toBe(`https://example.atlassian.net/browse/${stale.issueKey}`);
    expect(obj.title).toBe(`${stale.issueKey}: QA sign-off out of date`);
    expect(obj.text).toMatch(/because the requirement changed after sign-off/);
    expect(obj.text).not.toMatch(/hash|baseline|evidence/i);
    expect(await store.get(stale.issueId)).toMatchObject({
      issueKey: stale.issueKey,
      projectKey: stale.projectKey,
      firstAt: now,
    });
  });

  it('is idempotent per issue, version, code state and readers', async () => {
    await publishFinding(deps(), stale);
    now = '2026-12-18T10:05:00.000Z';
    expect(await publishFinding(deps(), stale)).toBe('unchanged');
    expect(connector.upserts).toBe(1);

    const next = { ...stale, versions: [...stale.versions, { ...stale.versions.at(-1)!, v: 99 }] };
    expect(await publishFinding(deps(), next)).toBe('published');
    expect(connector.upserts).toBe(2);
    const obj = connector.objects.get(findingId(stale.issueId))!;
    expect(obj.createdAt).toBe('2026-12-18T10:00:00.000Z');
    expect(obj.updatedAt).toBe(now);
  });

  it('republishes when who can see the issue changes, with a growing sequence', async () => {
    await publishFinding(deps(), stale);
    const first = connector.objects.get(findingId(stale.issueId))!.sequence;
    audience.byIssue.set(stale.issueKey, ['qa-1']);
    expect(await publishFinding(deps(), stale)).toBe('published');
    const obj = connector.objects.get(findingId(stale.issueId))!;
    expect(obj.readers).toEqual(['qa-1']);
    expect(obj.sequence).toBeGreaterThan(first);
  });

  it('withdraws the finding once every sign-off is current again', async () => {
    await publishFinding(deps(), stale);
    expect(await publishFinding(deps(), { ...pay118Current(), issueId: stale.issueId })).toBe(
      'removed',
    );
    expect(connector.objects.size).toBe(0);
    expect(await store.get(stale.issueId)).toBeUndefined();
  });

  it('never publishes current sign-offs', async () => {
    expect(await publishFinding(deps(), pay118Current())).toBe('skipped');
    expect(connector.upserts).toBe(0);
  });

  it('fails closed: no readers, too many readers or no answer withdraws instead', async () => {
    await publishFinding(deps(), stale);
    audience.byIssue.set(stale.issueKey, []);
    expect(await publishFinding(deps(), stale)).toBe('removed');

    audience.byIssue.set(
      stale.issueKey,
      Array.from({ length: 501 }, (_, i) => `u${i}`),
    );
    expect(await publishFinding(deps(), stale)).toBe('skipped');
    expect(connector.objects.size).toBe(0);

    audience.byIssue.set(stale.issueKey, ['qa-1']);
    await publishFinding(deps(), stale);
    audience.byIssue.delete(stale.issueKey);
    expect(await publishFinding(deps(), stale)).toBe('removed');
    expect(connector.objects.size).toBe(0);
  });

  it('only logs when the graph refuses the write', async () => {
    connector.fail = new Error('scope missing');
    expect(await publishFinding(deps(), stale)).toBe('failed');
    expect(log.join('\n')).toMatch(/not published.*scope missing/);
    expect(await store.get(stale.issueId)).toBeUndefined();
  });

  it(`stops adding new findings at ${MAX_PUBLISHED}, so the hourly sweep can revisit them all`, async () => {
    for (let i = 0; i < MAX_PUBLISHED; i++) {
      await store.set(`x${i}`, {
        issueKey: `X-${i}`,
        projectKey: 'X',
        fingerprint: 'f',
        firstAt: now,
        at: now,
        sequence: 1,
      });
    }
    expect(await publishFinding(deps(), stale)).toBe('skipped');
    expect(connector.upserts).toBe(0);
  });
});

describe('reconcileFindings (hourly sweep)', () => {
  it('refreshes readers, withdraws resolved or missing issues', async () => {
    await records.save(stale);
    await publishFinding(deps(), stale);
    await store.set('gone', {
      issueKey: 'PAY-404',
      projectKey: 'PAY',
      fingerprint: 'f',
      firstAt: now,
      at: now,
      sequence: 1,
    });
    audience.byIssue.set(stale.issueKey, ['qa-1']);

    const out = await reconcileFindings(deps());
    expect(out).toEqual({ checked: 2, published: 1, removed: 1, unchanged: 0, failed: 0 });
    expect(connector.objects.get(findingId(stale.issueId))?.readers).toEqual(['qa-1']);
    expect(await store.get('gone')).toBeUndefined();
  });

  it('does nothing without a connection', async () => {
    await store.setConnection(undefined);
    expect(await reconcileFindings(deps())).toEqual({
      checked: 0,
      published: 0,
      removed: 0,
      unchanged: 0,
      failed: 0,
    });
  });
});

describe('connectionChanged', () => {
  it('stores the connection, and forgets everything when it is deleted', async () => {
    await store.setConnection(undefined);
    await connectionChanged(deps(), { action: 'CREATED', connectionId: 'conn-2' });
    expect(await store.connection()).toBe('conn-2');
    await publishFinding(deps(), stale);
    expect(await store.list(10)).toEqual([stale.issueId]);

    await connectionChanged(deps(), { action: 'DELETED', connectionId: 'conn-2' });
    expect(await store.connection()).toBeUndefined();
    expect(await store.list(10)).toEqual([]);
  });

  it('starts over when the connection id changes, removing the old objects', async () => {
    await publishFinding(deps(), stale);
    expect(connector.objects.size).toBe(1);
    await connectionChanged(deps(), { action: 'UPDATED', connectionId: 'conn-3' });
    expect(await store.connection()).toBe('conn-3');
    expect(await store.list(10)).toEqual([]);
    expect(connector.objects.size).toBe(0);
  });

  it('ignores a payload without a connection id', async () => {
    await connectionChanged(deps(), { action: 'CREATED' });
    expect(await store.connection()).toBe('conn-1');
  });
});

describe('refreshIssue wiring', () => {
  const tracking = (withPublish: boolean) => ({
    jira: new FakeJira(),
    records,
    config: createConfigStore(kv),
    now: () => now,
    newId: () => 'x',
    log: (m: string) => log.push(m),
    ...(withPublish ? { publish: { connector, audience, store } } : {}),
  });

  it('publishes after a background re-assessment', async () => {
    audience.byIssue.set(PAY_102_LIVE.key, ['qa-1']);
    const out = await refreshIssue(tracking(true), stale, PAY_102_LIVE, DEFAULT_PROJECT_CONFIG);
    expect(out.evidence.some((e) => e.state === 'stale')).toBe(true);
    expect(connector.objects.get(findingId(stale.issueId))?.readers).toEqual(['qa-1']);
  });

  it('never publishes from the panel or agent paths (no publish deps)', async () => {
    await refreshIssue(tracking(false), stale, PAY_102_LIVE, DEFAULT_PROJECT_CONFIG);
    expect(connector.upserts).toBe(0);
  });

  it('a graph failure never fails the re-assessment', async () => {
    connector.fail = new Error('module not installed');
    audience.byIssue.set(PAY_102_LIVE.key, ['qa-1']);
    await expect(
      refreshIssue(tracking(true), stale, PAY_102_LIVE, DEFAULT_PROJECT_CONFIG),
    ).resolves.toBeDefined();
    expect(log.join('\n')).toMatch(/module not installed/);
  });
});
