import { beforeEach, describe, expect, it } from 'vitest';
import { FakeJira } from '../adapters/jira/fake';
import { createDemoStateStore, type DemoStateStore } from '../adapters/storage/demo-state';
import { MemoryStore } from '../adapters/storage/memory';
import { isDemoIssueDuringRun, type DemoGuardDeps } from './demo-guard';

let jira: FakeJira;
let deps: DemoGuardDeps;
let demoState: DemoStateStore;
let reads = 0;

const issue = (id: string, key: string, labels: string[]) => ({
  id,
  key,
  projectKey: 'KAN',
  status: 'To Do',
  issueType: 'Story',
  tracked: { summary: 'x', labels },
  fixVersions: [],
  links: [],
  subtasks: [],
});

beforeEach(async () => {
  jira = new FakeJira();
  reads = 0;
  const get = jira.getIssue.bind(jira);
  jira.getIssue = async (idOrKey: string) => {
    reads++;
    return get(idOrKey);
  };
  demoState = createDemoStateStore(new MemoryStore());
  deps = {
    jira,
    demoState,
    now: () => '2026-12-17T10:00:00.000Z',
  };
  jira.put(issue('1', 'KAN-1', ['changeguard-demo']));
  jira.put(issue('2', 'KAN-2', []));
});

const running = (until: string, issues = {}) =>
  demoState.save('KAN', {
    by: 'a',
    startedAt: '2026-12-17T09:59:00.000Z',
    done: [],
    issues,
    pushes: 0,
    runningUntil: until,
  });

describe('isDemoIssueDuringRun', () => {
  it('is false with no demo run going on, and reads nothing from Jira', async () => {
    expect(await isDemoIssueDuringRun(deps, { issueId: '1', issueKey: 'KAN-1' })).toBe(false);
    await running('2026-12-17T09:59:30.000Z'); // lock already expired
    expect(await isDemoIssueDuringRun(deps, { issueId: '1', issueKey: 'KAN-1' })).toBe(false);
    expect(reads).toBe(0);
  });

  it('skips an issue the running demo created, without a Jira read', async () => {
    await running('2026-12-17T10:00:30.000Z', { limit: { id: '1', key: 'KAN-1' } });
    expect(await isDemoIssueDuringRun(deps, { issueId: '1', issueKey: 'KAN-1' })).toBe(true);
    expect(reads).toBe(0);
  });

  it('uses the labels from the event, else reads them', async () => {
    await running('2026-12-17T10:00:30.000Z');
    expect(
      await isDemoIssueDuringRun(deps, { issueId: '2', projectKey: 'KAN', labels: ['x'] }),
    ).toBe(false);
    expect(reads).toBe(0);
    expect(await isDemoIssueDuringRun(deps, { issueId: '1', issueKey: 'KAN-1' })).toBe(true);
    expect(await isDemoIssueDuringRun(deps, { issueId: '2', issueKey: 'KAN-2' })).toBe(false);
    expect(reads).toBe(2);
  });

  it('does not skip when the issue cannot be read', async () => {
    await running('2026-12-17T10:00:30.000Z');
    expect(await isDemoIssueDuringRun(deps, { issueId: '99', issueKey: 'KAN-99' })).toBe(false);
  });
});
