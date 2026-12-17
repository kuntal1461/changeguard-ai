import { describe, expect, it } from 'vitest';
import { agentWorld } from '../../test/fixtures/agent';
import { draftTestUpdates } from './draft-test-updates';

describe('draftTestUpdates', () => {
  it('gives Rovo the changed criteria for PAY-102, including the premium exemption', async () => {
    const { deps } = await agentWorld();
    const out = await draftTestUpdates(deps, { issueKey: 'PAY-102' });
    expect(out).toMatchObject({
      fromVersion: 2,
      toVersion: 3,
      sinceSignOff: true,
      textAvailable: true,
    });
    expect(out.changedCriteria).toEqual([
      expect.objectContaining({
        criterion: 'AC-1',
        change: 'changed',
        before: 'Reject payments above ₹1,00,000',
        after: 'Reject payments above ₹50,000',
        numbers: ['100000 → 50000'],
      }),
      expect.objectContaining({
        criterion: 'AC-3',
        change: 'added',
        after: 'Premium customers are exempt',
        conditions: ['+exempt'],
      }),
    ]);
    expect(out.otherChanges.map((c) => c.field)).toEqual(['description']);
    expect(out.testsToUpdate.map((t) => t.key)).toEqual(['PAY-110', 'PAY-111', 'PAY-112']);
    expect(out.instructions).toContain('Given/When/Then');
  });

  it('with nothing stale, compares the latest version with the one before', async () => {
    const { deps } = await agentWorld();
    const out = await draftTestUpdates(deps, { issueKey: 'PAY-118' });
    expect(out).toMatchObject({
      fromVersion: 1,
      toVersion: 1,
      sinceSignOff: false,
      changedCriteria: [],
    });
  });
});
