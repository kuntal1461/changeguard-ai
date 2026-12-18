import { describe, expect, it } from 'vitest';
import { createConfigStore } from '../adapters/storage/config';
import { createGateOverrideStore } from '../adapters/storage/gate-overrides';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore } from '../adapters/storage/records';
import type { IssueRecord } from '../core/types';
import { DEFAULT_PROJECT_CONFIG } from '../shared/config/defaults';
import { pay102Assessed, pay118Assessed, pay118Current } from '../../test/fixtures/records';
import { checkReleaseGate } from './check-release-gate';

const STATUSES: Record<string, string> = { '10': 'Ready for Release', '11': 'Done' };

async function setup(
  record: IssueRecord | undefined,
  gate = { enabled: true, allowOverride: false },
) {
  const kv = new MemoryStore();
  if (record) await createRecordStore(kv).save(record);
  await createConfigStore(kv).setProject('PAY', {
    ...DEFAULT_PROJECT_CONFIG,
    releaseGate: { ...gate, targetStatus: 'ready for release' },
  });
  const statusCalls: string[] = [];
  const deps = {
    records: createRecordStore(kv),
    config: createConfigStore(kv),
    overrides: createGateOverrideStore(kv),
    statuses: {
      statusName: async (id: string) => {
        statusCalls.push(id);
        if (!(id in STATUSES)) throw new Error('no status');
        return STATUSES[id]!;
      },
    },
  };
  return { kv, deps, statusCalls };
}

const move = (issueId: string, issueKey: string, toStatusId = '10') => ({
  issueId,
  issueKey,
  toStatusId,
});

describe('checkReleaseGate', () => {
  it('blocks PAY-102 moving to Ready for Release with the PRD message', async () => {
    const { deps } = await setup(pay102Assessed());
    expect(await checkReleaseGate(deps, move('10102', 'PAY-102'))).toEqual({
      result: false,
      errorMessage:
        'ChangeGuard: QA sign-off covers v2 at a1b2c3, but the requirement is now v3. Re-approve or dismiss first.',
    });
  });

  it('names the commits for code drift', async () => {
    const { deps } = await setup(pay118Assessed());
    const d = await checkReleaseGate(deps, move('10118', 'PAY-118'));
    expect(d).toEqual({
      result: false,
      errorMessage:
        'ChangeGuard: QA sign-off covers v1 at d4e5f6, but 1 commit has landed since. Re-approve or dismiss first.',
    });
  });

  it('lets other transitions, current issues and unknown issues through', async () => {
    const a = await setup(pay102Assessed());
    expect(await checkReleaseGate(a.deps, move('10102', 'PAY-102', '11'))).toEqual({
      result: true,
    });
    const b = await setup(pay118Current());
    expect(await checkReleaseGate(b.deps, move('10118', 'PAY-118'))).toEqual({ result: true });
    expect(b.statusCalls).toEqual([]); // nothing stale: no Jira call
    const c = await setup(undefined);
    expect(await checkReleaseGate(c.deps, move('5', 'PAY-5'))).toEqual({ result: true });
  });

  it('matches saved target status IDs entirely from storage without a Jira request', async () => {
    const { deps, statusCalls } = await setup(pay102Assessed());
    const config = await deps.config.getProject('PAY');
    await deps.config.setProject('PAY', {
      ...config,
      releaseGate: { ...config.releaseGate, targetStatusIds: ['10', '12'] },
    });
    expect((await checkReleaseGate(deps, move('10102', 'PAY-102', '12'))).result).toBe(false);
    expect((await checkReleaseGate(deps, move('10102', 'PAY-102', '999'))).result).toBe(true);
    expect(statusCalls).toEqual([]);
  });

  it('does nothing when the gate is off', async () => {
    const { deps, statusCalls } = await setup(pay102Assessed(), {
      enabled: false,
      allowOverride: false,
    });
    expect(await checkReleaseGate(deps, move('10102', 'PAY-102'))).toEqual({ result: true });
    expect(statusCalls).toEqual([]);
  });

  it('honours an override for the current version only when overrides are allowed', async () => {
    const { kv, deps } = await setup(pay102Assessed(), { enabled: true, allowOverride: true });
    await createGateOverrideStore(kv).save('PAY', '10102', {
      by: 'admin',
      at: '2026-12-16T00:00:00Z',
      reason: 'hotfix',
      version: 3,
      signOffIds: ['e2'],
    });
    expect(await checkReleaseGate(deps, move('10102', 'PAY-102'))).toEqual({ result: true });

    const off = await setup(pay102Assessed(), { enabled: true, allowOverride: false });
    await createGateOverrideStore(off.kv).save('PAY', '10102', {
      by: 'admin',
      at: '2026-12-16T00:00:00Z',
      reason: 'hotfix',
      version: 3,
      signOffIds: ['e2'],
    });
    expect((await checkReleaseGate(off.deps, move('10102', 'PAY-102'))).result).toBe(false);
  });

  it('mentions the override and other stale sign-offs when they apply', async () => {
    const r = pay102Assessed();
    r.evidence.push({ ...r.evidence.find((e) => e.kind === 'qa')!, id: 'e3', kind: 'product' });
    const { deps } = await setup(r, { enabled: true, allowOverride: true });
    const d = await checkReleaseGate(deps, move('10102', 'PAY-102'));
    expect(d.result).toBe(false);
    expect(!d.result && d.errorMessage).toContain('1 other sign-off is also stale.');
    expect(!d.result && d.errorMessage).toContain('A project admin can allow it');
  });

  it('fails open when Jira cannot answer', async () => {
    const { deps } = await setup(pay102Assessed());
    expect(await checkReleaseGate(deps, move('10102', 'PAY-102', '999'))).toEqual({ result: true });
  });
});
