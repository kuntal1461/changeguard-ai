import { describe, expect, it } from 'vitest';
import { agentWorld, SITE } from '../../test/fixtures/agent';
import { pay102Assessed } from '../../test/fixtures/records';
import { FakeVisibility } from '../adapters/jira/visibility';
import { changeImpactReport, getChangeImpactReport } from './get-change-impact';

describe('getChangeImpactReport (agent view)', () => {
  it('cites PAY-102: QA approved v2, the story is v3, score 94 with rule ids and links', async () => {
    const { deps } = await agentWorld();
    const out = await getChangeImpactReport(deps, { issueKey: 'PAY-102', siteUrl: SITE });
    expect(out.issue).toEqual({ key: 'PAY-102', url: `${SITE}/browse/PAY-102` });
    expect(out.state).toBe('stale');
    expect(out.currentVersion).toBe(3);
    expect(out.latestChange).toMatchObject({
      version: 3,
      reason: 'Compliance asked for a lower cap',
    });
    expect(out.signOffs[0]).toMatchObject({ role: 'QA', approvedVersion: 2, state: 'stale' });
    expect(out.requirementChangesSinceSignOff?.fromVersion).toBe(2);
    expect(out.risk.score).toBe(94);
    expect(out.risk.rules.map((r) => r.id)).toContain('R1');
    expect(out.impact.find((i) => i.kind === 'test')).toMatchObject({
      key: 'PAY-110',
      url: `${SITE}/browse/PAY-110`,
    });
    expect(out.echoes.map((e) => e.stillMentions)).toContain('1,00,000');
  });

  it('cites the commit for PAY-118 code drift', async () => {
    const { deps } = await agentWorld();
    const out = await getChangeImpactReport(deps, { issueKey: 'PAY-118' });
    expect(out.codeAfterSignOff.map((c) => c.commit)).toEqual(['7a8b9c']);
    expect(out.risk).toMatchObject({ score: 76, band: 'High', drift: ['code'] });
  });

  it('distinguishes pruned historical text from an empty change list', () => {
    const record = pay102Assessed();
    delete record.versions[1]!.fields;
    const out = changeImpactReport({ record, hidden: 0 });
    expect(out.requirementChangesSinceSignOff).toEqual({
      fromVersion: 2,
      textNoLongerStored: true,
    });
  });

  it('leaves out linked issues the user cannot open and says how many', async () => {
    const { deps } = await agentWorld(new FakeVisibility(new Set(['PAY-111'])));
    const out = await getChangeImpactReport(deps, { issueKey: 'PAY-102' });
    expect(out.impact.map((i) => ('key' in i ? i.key : undefined))).not.toContain('PAY-110');
    expect(out.hiddenItems).toBeGreaterThan(0);
  });

  it('never uses internal words in its field names', async () => {
    const { deps } = await agentWorld();
    const json = JSON.stringify(await getChangeImpactReport(deps, { issueKey: 'PAY-102' }));
    expect(json).not.toMatch(/evidence|baseline|"hash"/i);
  });
});
