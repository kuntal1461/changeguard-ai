import { describe, expect, it } from 'vitest';
import { agentWorld } from '../../test/fixtures/agent';
import { getRetestPlan } from './get-retest-plan';

describe('getRetestPlan', () => {
  it('puts the test covering changed AC-1 first and marks the AC-2-only test not needed', async () => {
    const { deps } = await agentWorld();
    const out = await getRetestPlan(deps, { issueKey: 'PAY-102' });
    expect(out.changedCriteria).toEqual(['AC-1', 'AC-3']);
    expect(out.steps[0]).toMatchObject({
      step: 1,
      key: 'PAY-110',
      action: 'Retest',
      reason: 'Covers AC-1, which changed by v3.',
    });
    expect(out.steps[1]).toMatchObject({
      key: 'PAY-112',
      reason: 'Linked test; the story changed from v2 to v3 after QA approved.',
    });
    expect(out.notNeeded).toEqual([
      expect.objectContaining({
        key: 'PAY-111',
        reason: 'Covers only AC-2, which did not change.',
      }),
    ]);
    expect(out.steps.map((s) => s.kind)).toEqual(
      expect.arrayContaining(['subtask', 'dependent', 'page', 'file']),
    );
  });

  it('for code drift, names the commit to retest on', async () => {
    const { deps } = await agentWorld();
    const out = await getRetestPlan(deps, { issueKey: 'PAY-118' });
    expect(out.retestOnCommit).toBe('7a8b9c');
    expect(out.steps.filter((s) => s.kind === 'test').map((s) => s.reason)).toEqual([
      'Linked test; new code landed after sign-off (7a8b9c).',
      'Linked test; new code landed after sign-off (7a8b9c).',
    ]);
  });
});
