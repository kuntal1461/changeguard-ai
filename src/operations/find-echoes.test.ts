import { describe, expect, it } from 'vitest';
import { agentWorld, SITE } from '../../test/fixtures/agent';
import { FakeVisibility } from '../adapters/jira/visibility';
import { findEchoes } from './find-echoes';

describe('findEchoes', () => {
  it('finds PAY-130 and the spec page still saying 1,00,000', async () => {
    const { deps } = await agentWorld();
    const out = await findEchoes(deps, { issueKey: 'PAY-102', siteUrl: SITE });
    expect(out.removedValues).toEqual(['1,00,000']);
    expect(out.echoes).toEqual([
      { kind: 'issue', key: 'PAY-130', url: `${SITE}/browse/PAY-130`, stillMentions: '1,00,000' },
      { kind: 'page', title: 'Payment limits spec', stillMentions: '1,00,000' },
    ]);
  });

  it('hides an echo issue the user cannot open', async () => {
    const { deps } = await agentWorld(new FakeVisibility(new Set()));
    const out = await findEchoes(deps, { issueKey: 'PAY-102' });
    expect(out.echoes.map((e) => e.kind)).toEqual(['page']);
    expect(out.hiddenItems).toBeGreaterThan(0);
  });
});
