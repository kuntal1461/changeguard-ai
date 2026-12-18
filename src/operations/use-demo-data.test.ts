import { beforeEach, describe, expect, it } from 'vitest';
import { FakeJira, FakeJiraDemo } from '../adapters/jira/fake';
import { FakeProjectPermissions } from '../adapters/jira/permissions';
import { createConfigStore } from '../adapters/storage/config';
import { createDeliveryLog } from '../adapters/storage/deliveries';
import { createDemoStateStore } from '../adapters/storage/demo-state';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore } from '../adapters/storage/records';
import { LIMIT_STORY } from '../shared/config/demo-content';
import { simulatePush } from './simulate-push';
import {
  chooseTypes,
  DEMO_STEPS,
  DEMO_TIME_BUDGET_MS,
  getDemoStatus,
  RUN_LOCK_MS,
  useDemoData,
  type DemoDeps,
} from './use-demo-data';

let kv: MemoryStore;
let jira: FakeJira;
let demo: FakeJiraDemo;
let deps: DemoDeps;
let ms = 0;
let minute = 0;
let ids = 0;

const input = { projectKey: 'KAN', accountId: 'admin-1', confirmed: true };

beforeEach(() => {
  kv = new MemoryStore();
  jira = new FakeJira();
  demo = new FakeJiraDemo(jira);
  ms = 0;
  minute = 0;
  ids = 0;
  deps = {
    jira,
    demo,
    records: createRecordStore(kv),
    config: createConfigStore(kv),
    deliveries: createDeliveryLog(kv),
    demoState: createDemoStateStore(kv),
    permissions: new FakeProjectPermissions(new Set(['KAN'])),
    // every call moves the clock one minute on, so versions and sign-offs are ordered in time
    now: () => new Date(Date.UTC(2026, 11, 17, 10, minute++)).toISOString(),
    clockMs: () => ms,
    newId: () => `id${++ids}`,
    log: () => {},
  };
});

const recordOf = async (key: string) => {
  const issue = await jira.getIssue(key);
  return (await deps.records.load('KAN', issue.id))!;
};

describe('chooseTypes', () => {
  it('prefers Story, a Test type and a link type that names tests both ways', () => {
    expect(
      chooseTypes(
        [
          { name: 'Epic', subtask: false, level: 1 },
          { name: 'Story', subtask: false, level: 0 },
          { name: 'Test', subtask: false, level: 0 },
        ],
        [
          { name: 'Relates', inward: 'relates to', outward: 'relates to' },
          { name: 'Tests', inward: 'is tested by', outward: 'tests' },
        ],
      ),
    ).toEqual({ storyType: 'Story', testType: 'Test', linkType: 'Tests', testsRecognised: true });
  });

  it('falls back to Task and Relates on a plain site, and says tests are not recognised', () => {
    expect(
      chooseTypes(
        [
          { name: 'Task', subtask: false, level: 0 },
          { name: 'Subtask', subtask: true, level: -1 },
        ],
        [
          { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
          { name: 'Relates', inward: 'relates to', outward: 'relates to' },
        ],
      ),
    ).toEqual({ storyType: 'Task', testType: 'Task', linkType: 'Relates', testsRecognised: false });
  });
});

describe('useDemoData (T-1602)', () => {
  it('writes nothing without confirmation or for a non-admin', async () => {
    expect(await useDemoData(deps, { ...input, confirmed: false })).toEqual({
      ok: false,
      reason: 'not-confirmed',
    });
    expect(await useDemoData(deps, { ...input, projectKey: 'OTHER' })).toEqual({
      ok: false,
      reason: 'forbidden',
    });
    expect(demo.writes).toBe(0);
    expect(kv.keys()).toEqual([]);
  });

  it('builds worked example A: v3 with its reason, QA sign-off on v2 stale, 3 linked tests', async () => {
    const result = await useDemoData(deps, input);
    expect(result).toMatchObject({
      ok: true,
      status: 'done',
      complete: true,
      testsRecognised: true,
    });
    if (!result.ok) throw new Error('expected ok');
    expect(result.done).toBe(DEMO_STEPS.length);
    expect(demo.created.every((i) => i.labels.includes('changeguard-demo'))).toBe(true);
    expect(demo.created).toHaveLength(8);

    const limit = await recordOf(result.limitKey!);
    expect(limit.versions.map((v) => v.v)).toEqual([1, 2, 3]);
    expect(limit.versions[2]!.reason).toBe(LIMIT_STORY.reason);
    expect(limit.versions[2]!.fields!.acceptanceCriteria).toContain('rejected before it is sent');
    const qa = limit.evidence.find((e) => e.kind === 'qa')!;
    expect(qa).toMatchObject({ version: 2, by: 'admin-1', state: 'stale' });
    expect(limit.evidence.find((e) => e.kind === 'dev-start')).toMatchObject({ version: 1 });
    expect(limit.assessment!.rules.map((r) => r.id)).toEqual(
      expect.arrayContaining(['R1', 'R4', 'R5', 'R7']),
    );

    // worked example B: the approved code is in, QA signed off on it, nothing stale yet
    const rounding = await recordOf(result.roundingKey!);
    expect(rounding.code.events).toHaveLength(2);
    expect(rounding.evidence.find((e) => e.kind === 'qa')).toMatchObject({ state: 'valid' });
  });

  it('puts the acceptance criteria in the description when the field refuses them', async () => {
    demo.acFails = true;
    const result = await useDemoData(deps, input);
    if (!result.ok) throw new Error('expected ok');
    const limit = await recordOf(result.limitKey!);
    expect(limit.versions[2]!.fields!.description).toContain('rejected before it is sent');
    expect(limit.versions[2]!.fields!.description).toContain('₹50,000');
  });

  it('is idempotent: a second run creates nothing new', async () => {
    await useDemoData(deps, input);
    const writes = demo.writes;
    const again = await useDemoData(deps, input);
    expect(again).toMatchObject({ ok: true, status: 'already', complete: true });
    expect(demo.writes).toBe(writes);
  });

  it('stops at the time budget and carries on where it stopped', async () => {
    const run = demo.createIssue.bind(demo);
    demo.createIssue = async (issue) => {
      ms += DEMO_TIME_BUDGET_MS / 3;
      return run(issue);
    };
    const first = await useDemoData(deps, input);
    expect(first).toMatchObject({ ok: true, status: 'partial', complete: false });
    expect(demo.created.length).toBeLessThan(8);
    ms = 0;
    demo.createIssue = run;
    const second = await useDemoData(deps, input);
    expect(second).toMatchObject({ ok: true, status: 'done', complete: true });
    expect(demo.created).toHaveLength(8);
    expect(new Set(demo.created.map((c) => c.summary)).size).toBe(8);
  });

  it('refuses a second run while one is going on', async () => {
    await deps.demoState.save('KAN', {
      by: 'admin-1',
      startedAt: '2026-12-17T10:00:00Z',
      done: [],
      issues: {},
      pushes: 0,
      runningUntil: '2099-01-01T00:00:00Z',
    });
    expect(await useDemoData(deps, input)).toEqual({ ok: false, reason: 'busy' });
  });

  it('reports admin and progress for the project page', async () => {
    expect(await getDemoStatus(deps, 'KAN')).toMatchObject({
      admin: true,
      done: 0,
      complete: false,
    });
    await useDemoData(deps, input);
    expect(await getDemoStatus(deps, 'KAN')).toMatchObject({ admin: true, complete: true });
    expect(await getDemoStatus(deps, 'OTHER')).toMatchObject({ admin: false });
  });

  it('then "Simulate a push" makes the rounding QA sign-off stale through the webhook operation', async () => {
    const result = await useDemoData(deps, input);
    if (!result.ok) throw new Error('expected ok');
    const pushed = await simulatePush(deps, { projectKey: 'KAN' });
    expect(pushed).toMatchObject({ ok: true, status: 'recorded', issueKey: result.roundingKey });
    const rounding = await recordOf(result.roundingKey!);
    expect(rounding.code.events).toHaveLength(3);
    expect(rounding.code.events[2]!.message).toContain('[simulated]');
    expect(rounding.evidence.find((e) => e.kind === 'qa')).toMatchObject({ state: 'stale' });
    expect(rounding.assessment!.rules.map((r) => r.id)).toContain('R13');
  });
});

describe('useDemoData: crashes and races', () => {
  it('keeps the run lock short so a killed run does not block the next click for long', async () => {
    expect(DEMO_TIME_BUDGET_MS).toBeLessThanOrEqual(10_000);
    expect(RUN_LOCK_MS).toBeLessThanOrEqual(30_000);
    let lock: string | undefined;
    const run = demo.issueTypes.bind(demo);
    demo.issueTypes = async () => {
      lock = (await deps.demoState.load('KAN'))?.runningUntil;
      return run();
    };
    await useDemoData(deps, input);
    expect(lock).toBeDefined();
    // the lock was set at the first clock reading (minute 0)
    expect(Date.parse(lock!) - Date.UTC(2026, 11, 17, 10, 0)).toBe(RUN_LOCK_MS);
  });

  it('reuses an issue a crashed run created but did not remember', async () => {
    await deps.demoState.save('KAN', {
      by: 'admin-1',
      startedAt: '2026-12-17T09:00:00Z',
      done: ['types'],
      issues: {},
      pushes: 0,
      choices: { storyType: 'Story', testType: 'Test', linkType: 'Tests', testsRecognised: true },
    });
    const orphan = await demo.createIssue({
      projectKey: 'KAN',
      issueType: 'Story',
      summary: LIMIT_STORY.summary,
      description: { paragraphs: [LIMIT_STORY.v1] },
      labels: ['changeguard-demo'],
    });
    const result = await useDemoData(deps, input);
    if (!result.ok) throw new Error('expected ok');
    expect(result.limitKey).toBe(orphan.key);
    expect(demo.created).toHaveLength(8);
  });

  it('repairs sign-offs a concurrent write lost, so worked example A still shows QA stale', async () => {
    const edit = demo.setDescription.bind(demo);
    let edits = 0;
    demo.setDescription = async (key, text) => {
      await edit(key, text);
      // The issue trigger, running at the same time, saves an older copy without the sign-offs.
      if (++edits === 2) {
        const issue = await jira.getIssue(key);
        const stored = (await deps.records.load('KAN', issue.id))!;
        await deps.records.save({ ...stored, evidence: [] });
      }
    };
    const result = await useDemoData(deps, input);
    if (!result.ok) throw new Error('expected ok');
    expect(result.complete).toBe(true);
    const limit = await recordOf(result.limitKey!);
    expect(limit.evidence.find((e) => e.kind === 'qa')).toMatchObject({
      version: 2,
      state: 'stale',
    });
    expect(limit.evidence.find((e) => e.kind === 'dev-start')).toMatchObject({ version: 1 });
    expect(limit.versions[2]!.reason).toBe(LIMIT_STORY.reason);
  });
});
