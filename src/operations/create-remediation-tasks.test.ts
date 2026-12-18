import { describe, expect, it } from 'vitest';
import { agentWorld } from '../../test/fixtures/agent';
import { staleStoryWorld } from '../../test/fixtures/stale-story';
import { createRemediationTasks } from './create-remediation-tasks';
import { signOffVersion } from './sign-off-version';

const input = { issueId: '1', confirm: true as const, accountId: 'qa-account' };

describe('createRemediationTasks (T-1001)', () => {
  it('creates one Task per affected test, linked "relates to" the story and test', async () => {
    const w = staleStoryWorld();
    await w.makeStale();
    const r = await createRemediationTasks(w.deps, input);
    expect(r.outcome).toBe('created');
    expect(r.created).toEqual([
      { test: 'PAY-10', task: 'PAY-901' },
      { test: 'PAY-11', task: 'PAY-902' },
    ]);
    expect(w.tasks.tasks.map((t) => [t.projectKey, t.summary])).toEqual([
      ['PAY', 'Retest PAY-10 for PAY-1 v2'],
      ['PAY', 'Retest PAY-11 for PAY-1 v2'],
    ]);
    expect(w.tasks.tasks[0]!.description[0]).toEqual([
      {
        text: 'PAY-1 is now v2. Since sign-off, the story changed. The QA sign-off is out of date.',
      },
    ]);
    expect(w.tasks.links).toEqual([
      ['PAY-901', 'PAY-1'],
      ['PAY-901', 'PAY-10'],
      ['PAY-902', 'PAY-1'],
      ['PAY-902', 'PAY-11'],
    ]);
    const stored = await w.deps.records.load('PAY', '1');
    expect(stored?.audit.at(-1)).toMatchObject({
      type: 'remediation',
      by: 'qa-account',
      detail: 'Created retest tasks PAY-901, PAY-902 for v2 (PAY-10, PAY-11)',
    });
  });

  it('clicking twice creates the tasks once (idempotent per version + code)', async () => {
    const w = staleStoryWorld();
    await w.makeStale();
    await createRemediationTasks(w.deps, input);
    const again = await createRemediationTasks(w.deps, input);
    expect(again.outcome).toBe('already-created');
    expect(again.existing.map((t) => t.task)).toEqual(['PAY-901', 'PAY-902']);
    expect(w.tasks.tasks).toHaveLength(2);
    expect(w.tasks.links).toHaveLength(4);
  });

  it('a new version gets its own retest tasks', async () => {
    const w = staleStoryWorld();
    await w.makeStale();
    await createRemediationTasks(w.deps, input);
    w.clock.now = '2026-12-16T13:00:00Z';
    w.jira.put({
      ...(await w.jira.getIssue('1')),
      tracked: { summary: 'Payment limit', description: 'Maximum transaction amount is 40,000.' },
    });
    expect((await createRemediationTasks(w.deps, input)).outcome).toBe('created');
    expect(w.tasks.tasks).toHaveLength(4);
  });

  it('a retry after a partial failure creates only the missing task', async () => {
    const w = staleStoryWorld();
    await w.makeStale();
    w.tasks.failOn = 'PAY-11';
    const first = await createRemediationTasks(w.deps, input);
    expect(first.created.map((t) => t.test)).toEqual(['PAY-10']);
    expect(first.failed).toEqual(['PAY-11']);
    w.tasks.failOn = undefined;
    const second = await createRemediationTasks(w.deps, input);
    expect(second.created).toEqual([{ test: 'PAY-11', task: 'PAY-902' }]);
    expect(w.tasks.tasks).toHaveLength(2);
  });

  it('a retry repairs a failed link without creating a second task or link', async () => {
    const w = staleStoryWorld();
    await w.makeStale();
    w.tasks.failLinkTo = 'PAY-10';
    const first = await createRemediationTasks(w.deps, input);
    expect(first.unlinked).toEqual([{ test: 'PAY-10', task: 'PAY-901' }]);
    expect(w.tasks.links).toHaveLength(3);
    w.tasks.failLinkTo = undefined;
    const second = await createRemediationTasks(w.deps, input);
    expect(second.outcome).toBe('already-created');
    expect(second.unlinked).toEqual([]);
    expect(w.tasks.tasks).toHaveLength(2);
    expect(w.tasks.links).toHaveLength(4);
    expect(w.tasks.links).toContainEqual(['PAY-901', 'PAY-10']);
  });

  it('skips tests the user cannot see', async () => {
    const w = staleStoryWorld({ visible: new Set(['PAY-10']) });
    await w.makeStale();
    const r = await createRemediationTasks(w.deps, input);
    expect(r.created.map((t) => t.test)).toEqual(['PAY-10']);
    const stored = await w.deps.records.load('PAY', '1');
    // The stored impact set is not cut down to what this user sees.
    expect(stored?.assessment?.impact.filter((i) => i.kind === 'test')).toHaveLength(2);
  });

  it('creates tasks only for tests in the affected retest plan', async () => {
    const w = await agentWorld();
    const r = await createRemediationTasks(w.deps, { ...input, issueId: 'PAY-102' });
    expect(r.created.map((task) => task.test)).toEqual(['PAY-110', 'PAY-112']);
  });

  it('creates nothing when no sign-off is affected, or without confirmation', async () => {
    const w = staleStoryWorld();
    await signOffVersion(w.deps, { issueId: '1', accountId: 'qa-account', role: 'qa' });
    expect((await createRemediationTasks(w.deps, input)).outcome).toBe('nothing-to-retest');
    await expect(
      createRemediationTasks(w.deps, { issueId: '1' } as unknown as typeof input),
    ).rejects.toThrow();
    expect(w.tasks.tasks).toHaveLength(0);
  });
});
