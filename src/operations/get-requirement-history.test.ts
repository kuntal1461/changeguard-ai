import { describe, expect, it } from 'vitest';
import { agentWorld } from '../../test/fixtures/agent';
import { getRequirementHistory } from './get-requirement-history';

describe('getRequirementHistory', () => {
  it('lists v1 to v3 with reasons, the sign-off bound to v2, and the AC changes since', async () => {
    const { deps } = await agentWorld();
    const out = await getRequirementHistory(deps, { issueKey: 'PAY-102' });
    expect(out.versions.map((v) => v.version)).toEqual([1, 2, 3]);
    expect(out.versions[2]).toMatchObject({
      reason: 'Compliance asked for a lower cap',
      quickSavesMerged: 3,
    });
    expect(out.versions[2]!.changes[0]).toMatchObject({
      criterion: 'AC-1',
      numbers: ['100000 → 50000'],
    });
    expect(out.versions[1]!.approvedBy).toEqual([{ role: 'QA', by: 'qa-account', state: 'stale' }]);
    const since = out.changesSinceSignOff[0]!;
    expect(since).toMatchObject({ role: 'QA', fromVersion: 2, toVersion: 3 });
    expect(since.changes?.map((c) => c.criterion ?? c.field)).toEqual([
      'description',
      'AC-1',
      'AC-3',
    ]);
  });
});
