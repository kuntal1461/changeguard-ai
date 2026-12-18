import { beforeEach, describe, expect, it } from 'vitest';
import { FakeJira, FakeJiraComments, FakeJiraDemo } from '../adapters/jira/fake';
import { FakeProjectPermissions } from '../adapters/jira/permissions';
import { createCodeConnectionStore } from '../adapters/storage/code-connection';
import { createConfigStore } from '../adapters/storage/config';
import { createDeliveryLog } from '../adapters/storage/deliveries';
import { createDemoStateStore } from '../adapters/storage/demo-state';
import { MemoryStore } from '../adapters/storage/memory';
import { createNotificationLog } from '../adapters/storage/notifications';
import { createRecordStore } from '../adapters/storage/records';
import { recordCodeDelivery } from './record-code-event';
import { demoPush, driftMessage, simulatePush } from './simulate-push';
import { useDemoData, type DemoDeps } from './use-demo-data';

let kv: MemoryStore;
let jira: FakeJira;
let deps: DemoDeps;
let minute = 0;

beforeEach(() => {
  kv = new MemoryStore();
  jira = new FakeJira();
  minute = 0;
  let ids = 0;
  deps = {
    jira,
    demo: new FakeJiraDemo(jira),
    records: createRecordStore(kv),
    config: createConfigStore(kv),
    deliveries: createDeliveryLog(kv),
    demoState: createDemoStateStore(kv),
    codeConnection: createCodeConnectionStore(kv),
    permissions: new FakeProjectPermissions(new Set(['KAN'])),
    now: () => new Date(Date.UTC(2026, 11, 17, 10, minute++)).toISOString(),
    clockMs: () => 0,
    newId: () => `id${++ids}`,
    log: () => {},
  };
});

const roundingRecord = async () => {
  const state = (await deps.demoState.load('KAN'))!;
  return (await deps.records.load('KAN', state.issues.rounding!.id))!;
};

describe('demoPush', () => {
  it('builds a marked push on the story branch with stable commit ids', () => {
    const d = demoPush(
      'KAN',
      'KAN-6',
      1,
      [{ message: 'Refactor limit rounding', files: ['a'] }],
      't',
    );
    expect(d).toMatchObject({
      kind: 'push',
      repo: 'demo/payment-service',
      deliveryId: 'changeguard-demo:KAN:KAN-6:1',
      changes: [
        {
          branch: 'KAN-6-rounding',
          commits: [{ message: 'KAN-6 Refactor limit rounding [simulated]', files: ['a'] }],
        },
      ],
    });
    const again = demoPush('KAN', 'KAN-6', 1, [{ message: 'x', files: [] }], 't');
    const next = demoPush('KAN', 'KAN-6', 2, [{ message: 'x', files: [] }], 't');
    const sha = (x: typeof d) => (x.kind === 'push' ? x.changes[0]!.commits[0]!.sha : '');
    expect(sha(d)).toMatch(/^[0-9a-f]{40}$/);
    expect(sha(again)).toBe(sha(d));
    expect(sha(next)).not.toBe(sha(d));
  });

  it('names the first push like worked example B and numbers later ones', () => {
    expect(driftMessage(1)).toBe('Refactor limit rounding');
    expect(driftMessage(3)).toBe('Refactor limit rounding (3)');
  });
});

describe('simulatePush (T-1602)', () => {
  it('is for project admins only', async () => {
    await useDemoData(deps, { projectKey: 'KAN', accountId: 'a', confirmed: true });
    deps.permissions = new FakeProjectPermissions(new Set());
    expect(await simulatePush(deps, { projectKey: 'KAN' })).toEqual({
      ok: false,
      reason: 'forbidden',
    });
    expect((await roundingRecord()).code.events).toHaveLength(2);
  });

  it('needs the demo data first', async () => {
    expect(await simulatePush(deps, { projectKey: 'KAN' })).toEqual({
      ok: false,
      reason: 'no-demo-data',
    });
  });

  it('records each click as a new commit, and the repository shows as the demo one', async () => {
    await useDemoData(deps, { projectKey: 'KAN', accountId: 'a', confirmed: true });
    await simulatePush(deps, { projectKey: 'KAN' });
    const second = await simulatePush(deps, { projectKey: 'KAN' });
    expect(second).toMatchObject({ ok: true, status: 'recorded' });
    if (!second.ok) throw new Error('expected ok');
    expect(second.message).toContain('Refactor limit rounding (2) [simulated]');
    const record = await roundingRecord();
    expect(record.code.events).toHaveLength(4);
    expect((await deps.demoState.load('KAN'))!.pushes).toBe(2);
    // Simulated pushes are not a real repository: repository health and code areas ignore them.
    expect(await deps.codeConnection!.repos()).toEqual([]);
    expect(await deps.codeConnection!.areas('KAN')).toEqual({});
  });

  it('never posts the automatic High risk comment, even when the project switched it on', async () => {
    const comments = new FakeJiraComments();
    deps = { ...deps, autoNotify: { comments, notifications: createNotificationLog(kv) } };
    await useDemoData(deps, { projectKey: 'KAN', accountId: 'a', confirmed: true });
    const project = await deps.config.getProject('KAN');
    await deps.config.setProject('KAN', {
      ...project,
      highRiskPaths: ['src/payment/**'],
      autoCommentHighRisk: true,
    } as typeof project);
    await simulatePush(deps, { projectKey: 'KAN' });
    const record = await roundingRecord();
    expect(['High', 'Critical']).toContain(record.assessment?.band);
    expect(comments.comments).toHaveLength(0);

    // the same drift from a real webhook delivery does comment
    const state = (await deps.demoState.load('KAN'))!;
    const real = demoPush(
      'KAN',
      state.issues.rounding!.key,
      9,
      [{ message: 'fix', files: ['src/payment/Rounding.java'] }],
      't',
    );
    if (real.kind !== 'push') throw new Error('expected a push');
    await recordCodeDelivery(deps, { ...real, deliveryId: 'github-1' });
    expect(comments.comments).toHaveLength(1);
  });

  it('a replayed simulated delivery adds nothing (same path as the webhook)', async () => {
    await useDemoData(deps, { projectKey: 'KAN', accountId: 'a', confirmed: true });
    const state = (await deps.demoState.load('KAN'))!;
    const delivery = demoPush('KAN', state.issues.rounding!.key, 0, [], 't');
    expect(await recordCodeDelivery(deps, delivery)).toEqual({ status: 'duplicate', issues: [] });
  });
});
