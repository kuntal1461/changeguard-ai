import { describe, expect, it } from 'vitest';
import { agentWorld } from '../../test/fixtures/agent';
import { getCodeActivity } from './get-code-activity';

describe('getCodeActivity', () => {
  it('answers "Which commits landed on PAY-118 after QA signed off?" with 7a8b9c', async () => {
    const { deps } = await agentWorld();
    const out = await getCodeActivity(deps, { issueKey: 'PAY-118' });
    expect(out.pullRequests).toEqual([
      expect.objectContaining({ id: 57, state: 'MERGED', headCommit: '7a8b9c' }),
    ]);
    expect(out.events.map((e) => [e.type, e.commit, e.kind, e.afterSignOffOf])).toEqual([
      ['pr-merged', '7a8b9c', 'material', ['QA']],
      ['push', '7a8b9c', 'material', ['QA']],
    ]);
    expect(out.events[1]).toMatchObject({ message: 'Refactor limit rounding', highRiskPath: true });
    expect(out.signOffs[0]!.approvedCode.commits).toEqual(['d4e5f6']);
  });
});
