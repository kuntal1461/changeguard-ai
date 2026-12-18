import { describe, expect, it } from 'vitest';
import { FIXTURE_NOW, PAY_118_FACTS, pay118Record } from '../../test/fixtures/records';
import { PAY_118 } from '../../test/fixtures/pay-118';
import { FakeJira } from '../adapters/jira/fake';
import { FakeProjectPermissions } from '../adapters/jira/permissions';
import { createConfigStore } from '../adapters/storage/config';
import { MemoryStore } from '../adapters/storage/memory';
import { assess } from '../core/assess';
import { assessConfigFor } from './engine-config';
import { updateProjectSettings } from './update-project-settings';

/** Run the engine on PAY-118 with whatever PAY has saved in config:PAY. */
async function scorePay118(highRiskPaths?: string[]) {
  const config = createConfigStore(new MemoryStore());
  if (highRiskPaths) {
    const saved = await updateProjectSettings(
      {
        config,
        permissions: new FakeProjectPermissions(new Set(['PAY'])),
        jira: new FakeJira(),
        statuses: { projectStatusIds: async () => [] },
      },
      'PAY',
      { highRiskPaths },
    );
    expect(saved.ok).toBe(true);
  }
  const project = await config.getProject('PAY');
  return assess(pay118Record(), PAY_118_FACTS, assessConfigFor(project), FIXTURE_NOW).assessment;
}

describe('engine config from project settings (T-1103)', () => {
  it('a saved high-risk path makes R14 fire for PAY-118: 76 High', async () => {
    const a = await scorePay118(['src/payment/**']);
    expect(a.rules.find((r) => r.id === 'R14')).toEqual(
      PAY_118.expected.rules.find((r) => r.id === 'R14'),
    );
    expect([a.score, a.band]).toEqual([PAY_118.expected.score, PAY_118.expected.band]);
  });

  it('without the setting R14 does not fire: 66', async () => {
    const a = await scorePay118();
    expect(a.rules.map((r) => r.id)).not.toContain('R14');
    expect(a.score).toBe(66);
  });

  it('saved weights reach the score', async () => {
    const config = createConfigStore(new MemoryStore());
    await updateProjectSettings(
      {
        config,
        permissions: new FakeProjectPermissions(new Set(['PAY'])),
        jira: new FakeJira(),
        statuses: { projectStatusIds: async () => [] },
      },
      'PAY',
      { highRiskPaths: ['src/payment/**'], ruleWeights: { R14: 0 } },
    );
    const project = await config.getProject('PAY');
    const a = assess(pay118Record(), PAY_118_FACTS, assessConfigFor(project), FIXTURE_NOW);
    expect(a.assessment.score).toBe(66);
  });
});
