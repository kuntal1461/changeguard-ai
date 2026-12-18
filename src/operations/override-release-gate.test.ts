import { describe, expect, it } from 'vitest';
import { FakeJira } from '../adapters/jira/fake';
import type { IssueData } from '../adapters/jira/issues';
import { FakeProjectPermissions } from '../adapters/jira/permissions';
import { createConfigStore } from '../adapters/storage/config';
import { createGateOverrideStore } from '../adapters/storage/gate-overrides';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore } from '../adapters/storage/records';
import { DEFAULT_PROJECT_CONFIG } from '../shared/config/defaults';
import { pay102Assessed, pay118Current } from '../../test/fixtures/records';
import { overrideReleaseGate } from './override-release-gate';

const issueData = (id: string, key: string, projectKey = 'PAY'): IssueData => ({
  id,
  key,
  projectKey,
  status: 'QA Approved',
  issueType: 'Story',
  tracked: {},
  fixVersions: [],
  links: [],
  subtasks: [],
});

async function setup(opts: { admin?: boolean; allowOverride?: boolean; enabled?: boolean } = {}) {
  const kv = new MemoryStore();
  const records = createRecordStore(kv);
  await records.save(pay102Assessed());
  await records.save(pay118Current());
  await createConfigStore(kv).setProject('PAY', {
    ...DEFAULT_PROJECT_CONFIG,
    releaseGate: {
      enabled: opts.enabled ?? true,
      targetStatus: 'Ready for Release',
      allowOverride: opts.allowOverride ?? true,
    },
  });
  const jira = new FakeJira();
  jira.put(issueData('10102', 'PAY-102'));
  jira.put(issueData('10118', 'PAY-118'));
  jira.put(issueData('20001', 'OPS-1', 'OPS'));
  const deps = {
    jira,
    permissions: new FakeProjectPermissions(opts.admin === false ? new Set() : new Set(['PAY'])),
    config: createConfigStore(kv),
    records,
    overrides: createGateOverrideStore(kv),
    now: () => '2026-12-17T10:00:00Z',
  };
  return { deps, records };
}

const input = (issueId: string, reason: unknown = 'Hotfix for the payment outage') => ({
  projectKey: 'PAY',
  issueId,
  accountId: 'admin-account',
  reason,
});

describe('overrideReleaseGate', () => {
  it('records the override and writes it to the history, once', async () => {
    const { deps, records } = await setup();
    expect(await overrideReleaseGate(deps, input('10102'))).toEqual({
      ok: true,
      outcome: 'recorded',
    });
    expect(await deps.overrides.load('PAY', '10102')).toEqual({
      by: 'admin-account',
      at: '2026-12-17T10:00:00Z',
      reason: 'Hotfix for the payment outage',
      version: 3,
      signOffIds: ['e2'],
      materialShas: [],
    });
    const audit = (await records.load('PAY', '10102'))!.audit;
    expect(audit[audit.length - 1]).toEqual({
      at: '2026-12-17T10:00:00Z',
      type: 'override',
      by: 'admin-account',
      detail:
        'Release gate override on v3 for stale QA sign-off. Reason: Hotfix for the payment outage',
    });
    expect(await overrideReleaseGate(deps, input('10102'))).toEqual({
      ok: true,
      outcome: 'already',
    });
    expect((await records.load('PAY', '10102'))!.audit.length).toBe(audit.length);
  });

  it('requires and records a new override when material code changes on the same story version', async () => {
    const { deps, records } = await setup();
    expect(await overrideReleaseGate(deps, input('10102'))).toMatchObject({ outcome: 'recorded' });
    const record = (await records.load('PAY', '10102'))!;
    record.code.events.push({
      at: '2026-12-17T09:00:00Z',
      type: 'push',
      sha: 'abcdef0',
      class: 'material',
      highRisk: false,
    });
    await records.save(record);
    expect(await overrideReleaseGate(deps, input('10102', 'Reviewed new code'))).toMatchObject({
      outcome: 'recorded',
    });
    expect(await deps.overrides.load('PAY', '10102')).toMatchObject({
      materialShas: ['abcdef0'],
      reason: 'Reviewed new code',
    });
    expect(await overrideReleaseGate(deps, input('10102'))).toMatchObject({ outcome: 'already' });
  });

  it('refuses non-admins, other projects, empty reasons and a gate without overrides', async () => {
    expect(await overrideReleaseGate((await setup({ admin: false })).deps, input('10102'))).toEqual(
      {
        ok: false,
        reason: 'forbidden',
      },
    );
    const { deps } = await setup();
    expect(await overrideReleaseGate(deps, input('20001'))).toEqual({
      ok: false,
      reason: 'forbidden',
    });
    expect(await overrideReleaseGate(deps, input('404'))).toEqual({
      ok: false,
      reason: 'forbidden',
    });
    expect(await overrideReleaseGate(deps, input('10102', '  '))).toEqual({
      ok: false,
      reason: 'invalid-reason',
    });
    expect(await overrideReleaseGate(deps, input('10102', 'x'.repeat(501)))).toEqual({
      ok: false,
      reason: 'invalid-reason',
    });
    expect(
      await overrideReleaseGate((await setup({ allowOverride: false })).deps, input('10102')),
    ).toEqual({ ok: false, reason: 'gate-off' });
  });

  it('has nothing to override on an issue the gate would not block', async () => {
    const { deps } = await setup();
    expect(await overrideReleaseGate(deps, input('10118'))).toEqual({
      ok: false,
      reason: 'not-blocked',
    });
  });
});
