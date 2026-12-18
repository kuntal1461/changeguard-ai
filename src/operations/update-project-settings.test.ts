import { beforeEach, describe, expect, it } from 'vitest';
import { FakeJira } from '../adapters/jira/fake';
import { FakeProjectPermissions } from '../adapters/jira/permissions';
import { createConfigStore } from '../adapters/storage/config';
import { MemoryStore } from '../adapters/storage/memory';
import { DEFAULT_PROJECT_CONFIG } from '../shared/config/defaults';
import {
  getProjectSettings,
  updateProjectSettings,
  validateProjectSettings,
  type SettingsDeps,
} from './update-project-settings';

let kv: MemoryStore;
let deps: SettingsDeps;

beforeEach(() => {
  kv = new MemoryStore();
  const jira = new FakeJira();
  jira.fields = [
    { id: 'summary', name: 'Summary' },
    { id: 'customfield_10050', name: 'Acceptance Criteria' },
  ];
  deps = {
    config: createConfigStore(kv),
    permissions: new FakeProjectPermissions(new Set(['PAY'])),
    jira,
    statuses: {
      projectStatusIds: async (_project, name) =>
        name === 'Ready for Release' ? ['10', '12'] : [],
    },
    log: () => {},
  };
});

const valid = (input: unknown) => validateProjectSettings(input, DEFAULT_PROJECT_CONFIG);

describe('validateProjectSettings', () => {
  it('keeps everything when nothing is sent', () => {
    expect(valid({})).toEqual({ ok: true, config: DEFAULT_PROJECT_CONFIG });
    expect(valid(undefined)).toEqual({ ok: true, config: DEFAULT_PROJECT_CONFIG });
  });

  it('accepts the severity comment switch (T-0903) only as true or false', () => {
    expect(valid({ autoCommentHighRisk: true })).toMatchObject({
      ok: true,
      config: { autoCommentHighRisk: true },
    });
    expect(valid({ autoCommentHighRisk: 'yes' })).toEqual({ ok: false, errors: ['auto-comment'] });
  });

  it('cleans path patterns: trimmed, no blanks, no duplicates', () => {
    const r = valid({ highRiskPaths: [' src/payment/** ', '', 'src/payment/**'] });
    expect(r).toMatchObject({ ok: true, config: { highRiskPaths: ['src/payment/**'] } });
  });

  it('rejects patterns that break the limits', () => {
    expect(valid({ minorPaths: Array.from({ length: 51 }, (_, i) => `p${i}/**`) })).toEqual({
      ok: false,
      errors: ['minor-paths'],
    });
    expect(valid({ highRiskPaths: ['a'.repeat(201)] })).toMatchObject({ ok: false });
    expect(valid({ highRiskPaths: ['src/pay ment/**'] })).toMatchObject({ ok: false });
    expect(valid({ highRiskPaths: 'src/payment/**' })).toMatchObject({ ok: false });
    expect(valid({ highRiskPaths: [3] })).toMatchObject({ ok: false });
  });

  it('normalises status names and allows one role per status', () => {
    expect(valid({ statusMap: { ' QA  Passed ': 'qa' } })).toMatchObject({
      ok: true,
      config: { statusMap: { 'qa passed': 'qa' } },
    });
    expect(valid({ statusMap: { 'QA Passed': 'qa', 'qa passed ': 'uat' } })).toEqual({
      ok: false,
      errors: ['status-map'],
    });
    expect(valid({ statusMap: { Done: 'boss' } })).toMatchObject({ ok: false });
    expect(valid({ statusMap: { '': 'qa' } })).toMatchObject({ ok: false });
  });

  it('accepts a custom field id or automatic, nothing else', () => {
    expect(valid({ acFieldId: 'customfield_10050' })).toMatchObject({
      ok: true,
      config: { acFieldId: 'customfield_10050' },
    });
    const auto = valid({ acFieldId: null });
    expect(auto.ok && 'acFieldId' in auto.config).toBe(false);
    expect(valid({ acFieldId: 'description' })).toEqual({ ok: false, errors: ['ac-field'] });
  });

  it('merges weights for known rules within 0 to 2', () => {
    const r = valid({ ruleWeights: { R14: 1.5, R7: 0 } });
    expect(r.ok && r.config.ruleWeights).toMatchObject({ R14: 1.5, R7: 0, R1: 1 });
    expect(valid({ ruleWeights: { R99: 1 } })).toMatchObject({ ok: false });
    expect(valid({ ruleWeights: { R1: 3 } })).toMatchObject({ ok: false });
    expect(valid({ ruleWeights: { R1: null } })).toMatchObject({ ok: false });
    expect(valid({ ruleWeights: { R1: '1' } })).toMatchObject({ ok: false });
  });

  it('updates the release gate and needs a target status', () => {
    expect(
      valid({ releaseGate: { enabled: true, targetStatus: ' Ready for Release ' } }),
    ).toMatchObject({
      ok: true,
      config: {
        releaseGate: { enabled: true, targetStatus: 'Ready for Release', allowOverride: true },
      },
    });
    expect(valid({ releaseGate: { targetStatus: '  ' } })).toEqual({
      ok: false,
      errors: ['target-status'],
    });
  });

  it('reports every bad field at once', () => {
    expect(valid({ acFieldId: 'x', ruleWeights: { R1: -1 } })).toEqual({
      ok: false,
      errors: ['ac-field', 'rule-weight'],
    });
  });
});

describe('project settings for admins only', () => {
  it('refuses a non-admin on read and on save, and stores nothing', async () => {
    expect(await getProjectSettings(deps, 'OPS')).toEqual({ ok: false, reason: 'forbidden' });
    expect(await updateProjectSettings(deps, 'OPS', { highRiskPaths: ['x/**'] })).toEqual({
      ok: false,
      reason: 'forbidden',
    });
    expect(kv.keys()).toEqual([]);
  });

  it('fails closed when Jira cannot answer the permission check', async () => {
    deps.permissions = {
      canAdministerProject: () => Promise.reject(new Error('Jira 500')),
    };
    expect(await updateProjectSettings(deps, 'PAY', {})).toEqual({
      ok: false,
      reason: 'forbidden',
    });
  });

  it('reads the defaults, the custom fields and the field found by name', async () => {
    await deps.config.setGlobal({ acFieldId: 'customfield_10050' });
    const r = await getProjectSettings(deps, 'PAY');
    expect(r).toEqual({
      ok: true,
      settings: {
        config: DEFAULT_PROJECT_CONFIG,
        fields: [{ id: 'customfield_10050', name: 'Acceptance Criteria' }],
        detectedAcFieldId: 'customfield_10050',
      },
    });
  });

  it('saves PAY high-risk paths to config:PAY', async () => {
    const r = await updateProjectSettings(deps, 'PAY', { highRiskPaths: ['src/payment/**'] });
    expect(r).toMatchObject({
      ok: true,
      settings: { config: { highRiskPaths: ['src/payment/**'] } },
    });
    expect(kv.keys()).toEqual(['config:PAY']);
    expect((await deps.config.getProject('PAY')).highRiskPaths).toEqual(['src/payment/**']);
  });

  it('stores the workflow status ids when the gate is enabled and preserves the previous config on invalid status', async () => {
    const r = await updateProjectSettings(deps, 'PAY', {
      releaseGate: { enabled: true, targetStatus: 'Ready for Release' },
    });
    expect(r).toMatchObject({
      ok: true,
      settings: { config: { releaseGate: { enabled: true, targetStatusIds: ['10', '12'] } } },
    });
    expect(
      await updateProjectSettings(deps, 'PAY', { releaseGate: { targetStatus: 'Missing Status' } }),
    ).toEqual({ ok: false, reason: 'invalid', errors: ['target-status'] });
    expect((await deps.config.getProject('PAY')).releaseGate).toMatchObject({
      targetStatus: 'Ready for Release',
      targetStatusIds: ['10', '12'],
    });
    await updateProjectSettings(deps, 'PAY', { releaseGate: { enabled: false } });
    expect((await deps.config.getProject('PAY')).releaseGate.targetStatusIds).toBeUndefined();
  });

  it('does not store invalid input', async () => {
    const r = await updateProjectSettings(deps, 'PAY', { ruleWeights: { R1: 9 } });
    expect(r).toEqual({ ok: false, reason: 'invalid', errors: ['rule-weight'] });
    expect(kv.keys()).toEqual([]);
  });
});
