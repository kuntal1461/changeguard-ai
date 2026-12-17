import { describe, expect, it } from 'vitest';
import { agentWorld } from '../../test/fixtures/agent';
import { createRemediationTasks } from './create-remediation-tasks';

const input = { issueKey: 'PAY-102', accountId: 'qa-lead' };

describe('createRemediationTasks', () => {
  it('without confirmation, creates nothing and lists what it would create', async () => {
    const world = await agentWorld();
    const out = await createRemediationTasks(world.deps, { ...input, confirmed: false });
    expect(out.outcome).toBe('confirmation-needed');
    expect(out.wouldCreate?.map((t) => t.summary)).toEqual([
      'Retest PAY-110 for PAY-102 v3',
      'Retest PAY-112 for PAY-102 v3',
    ]);
    expect(world.tasks.tasks).toHaveLength(0);
    expect(world.comments.comments).toHaveLength(0);
  });

  it('after confirmation, creates one linked Task per test and one re-approval comment', async () => {
    const world = await agentWorld();
    const out = await createRemediationTasks(world.deps, { ...input, confirmed: true });
    expect(out.outcome).toBe('created');
    expect(out.tasks.map((t) => [t.test, t.task, t.created])).toEqual([
      ['PAY-110', 'PAY-900', true],
      ['PAY-112', 'PAY-901', true],
    ]);
    expect(world.tasks.links).toEqual([
      ['PAY-900', 'PAY-102'],
      ['PAY-900', 'PAY-110'],
      ['PAY-901', 'PAY-102'],
      ['PAY-901', 'PAY-112'],
    ]);
    expect(out.reapprovalComment).toEqual({ outcome: 'notified', roles: ['QA'] });
    expect(world.comments.comments).toHaveLength(1);
    const stored = await world.deps.records.load('PAY', '10102');
    expect(stored!.audit.map((a) => a.detail)).toContain(
      'Created retest tasks PAY-900 and PAY-901 for v3',
    );
  });

  it('is idempotent per version and code: a second run creates nothing new', async () => {
    const world = await agentWorld();
    await createRemediationTasks(world.deps, { ...input, confirmed: true });
    const again = await createRemediationTasks(world.deps, { ...input, confirmed: true });
    expect(again.outcome).toBe('already-created');
    expect(again.tasks.every((t) => !t.created)).toBe(true);
    expect(again.reapprovalComment?.outcome).toBe('already-notified');
    expect(world.tasks.tasks).toHaveLength(2);
    expect(world.comments.comments).toHaveLength(1);
  });

  it('after a partial failure, a retry creates only the missing task', async () => {
    const world = await agentWorld();
    world.tasks.failOn = 'PAY-112';
    await expect(
      createRemediationTasks(world.deps, { ...input, confirmed: true }),
    ).rejects.toThrow();
    world.tasks.failOn = undefined;
    const out = await createRemediationTasks(world.deps, { ...input, confirmed: true });
    expect(out.tasks.map((t) => [t.test, t.created])).toEqual([
      ['PAY-110', false],
      ['PAY-112', true],
    ]);
    expect(world.tasks.tasks.map((t) => t.summary)).toEqual([
      'Retest PAY-110 for PAY-102 v3',
      'Retest PAY-112 for PAY-102 v3',
    ]);
  });

  it('creates nothing when no sign-off is stale', async () => {
    const world = await agentWorld();
    const r = (await world.deps.records.load('PAY', '10102'))!;
    r.evidence = r.evidence.map((e) => ({ ...e, state: e.state === 'stale' ? 'valid' : e.state }));
    await world.deps.records.save(r);
    const out = await createRemediationTasks(world.deps, { ...input, confirmed: true });
    expect(out.outcome).toBe('nothing-stale');
    expect(world.tasks.tasks).toHaveLength(0);
  });
});
