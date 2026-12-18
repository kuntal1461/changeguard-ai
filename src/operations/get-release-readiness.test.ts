import { describe, expect, it } from 'vitest';
import { FakeProjectPermissions } from '../adapters/jira/permissions';
import { FakeJiraSearch, type SearchedIssue } from '../adapters/jira/search';
import { createConfigStore } from '../adapters/storage/config';
import { createGateOverrideStore } from '../adapters/storage/gate-overrides';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore } from '../adapters/storage/records';
import type { IssueRecord } from '../core/types';
import { DEFAULT_PROJECT_CONFIG } from '../shared/config/defaults';
import { pay102TwoStale, pay118Assessed, pay118Current } from '../../test/fixtures/records';
import { getReleaseReadiness, staleJql, staleRow } from './get-release-readiness';

const issue = (id: string, key: string, versions = ['2.4']): SearchedIssue => ({
  id,
  key,
  summary: `${key} summary`,
  status: 'QA Approved',
  fixVersions: versions,
  assignee: 'Dev One',
});

async function setup(opts: { records: IssueRecord[]; issues: SearchedIssue[]; admin?: boolean }) {
  const kv = new MemoryStore();
  const records = createRecordStore(kv);
  for (const r of opts.records) await records.save(r);
  const search = new FakeJiraSearch(opts.issues, [
    { id: '1', name: '2.3', released: true, archived: false },
    { id: '2', name: '2.4', released: false, archived: false, releaseDate: '2026-12-20' },
    { id: '3', name: '2.5', released: false, archived: false },
  ]);
  const deps = {
    search,
    records,
    config: createConfigStore(kv),
    overrides: createGateOverrideStore(kv),
    permissions: new FakeProjectPermissions(opts.admin ? new Set(['PAY']) : new Set()),
  };
  return { kv, deps, search };
}

describe('getReleaseReadiness', () => {
  it('counts the demo release: 3 stale approvals (2 requirement, 1 code), 2 Critical', async () => {
    const { deps, search } = await setup({
      records: [pay102TwoStale(), pay118Assessed()],
      issues: [issue('10102', 'PAY-102'), issue('10118', 'PAY-118')],
    });
    const r = await getReleaseReadiness(deps, 'PAY');
    expect(search.queries).toEqual([staleJql('PAY')]);
    expect(staleJql('PAY')).toBe('project = "PAY" AND changeguardStale = "true" ORDER BY key ASC');
    expect(r.cards.map((c) => c.name)).toEqual(['2.4', '2.5']);
    const card = r.cards[0]!;
    expect(card).toMatchObject({
      staleApprovals: 3,
      issues: 2,
      byDrift: { requirement: 2, code: 1, design: 0 },
      byBand: { Critical: 2, High: 1, Medium: 0, Low: 0 },
      byRole: { QA: 2, Product: 1 },
      releaseDate: '2026-12-20',
    });
    expect(r.cards[1]!.staleApprovals).toBe(0);
    expect(r.rows.map((x) => [x.key, x.roles, x.drift, x.band])).toEqual([
      ['PAY-102', ['QA', 'Product'], ['requirement'], 'Critical'],
      ['PAY-118', ['QA'], ['code'], 'High'],
    ]);
    expect(r.rows[0]).toMatchObject({
      reason: 'Compliance asked for a lower cap',
      lastChangeAt: '2026-12-15T10:40:00Z',
      assignee: 'Dev One',
      blocksRelease: true,
      overridden: false,
    });
    expect(r.canOverride).toBe(false);
  });

  it('leaves out issues whose record is no longer stale or is missing', async () => {
    const { deps } = await setup({
      records: [pay118Current()],
      issues: [issue('10118', 'PAY-118'), issue('99', 'PAY-99')],
    });
    const r = await getReleaseReadiness(deps, 'PAY');
    expect(r.rows).toEqual([]);
    expect(r.cards[0]!.staleApprovals).toBe(0);
  });

  it('lists only what the search (as the user) returned', async () => {
    const { deps } = await setup({
      records: [pay102TwoStale(), pay118Assessed()],
      issues: [issue('10118', 'PAY-118')],
    });
    const r = await getReleaseReadiness(deps, 'PAY');
    expect(r.rows.map((x) => x.key)).toEqual(['PAY-118']);
  });

  it('marks overrides and lets admins override when the gate allows it', async () => {
    const { kv, deps } = await setup({
      records: [pay102TwoStale()],
      issues: [issue('10102', 'PAY-102')],
      admin: true,
    });
    await createConfigStore(kv).setProject('PAY', {
      ...DEFAULT_PROJECT_CONFIG,
      releaseGate: { enabled: true, targetStatus: 'Ready for Release', allowOverride: true },
    });
    await createGateOverrideStore(kv).save('PAY', '10102', {
      by: 'admin',
      at: '2026-12-16T00:00:00Z',
      reason: 'hotfix',
      version: 3,
      signOffIds: ['e2', 'e3'],
    });
    const r = await getReleaseReadiness(deps, 'PAY');
    expect(r.canOverride).toBe(true);
    expect(r.rows[0]).toMatchObject({ blocksRelease: true, overridden: true });

    await createConfigStore(kv).setProject('PAY', {
      ...DEFAULT_PROJECT_CONFIG,
      releaseGate: { enabled: true, targetStatus: 'Ready for Release', allowOverride: false },
    });
    const disabled = await getReleaseReadiness(deps, 'PAY');
    expect(disabled.canOverride).toBe(false);
    expect(disabled.rows[0]).toMatchObject({ blocksRelease: true, overridden: false });
  });
});

describe('staleRow', () => {
  it('needs a record with a stale sign-off', () => {
    expect(staleRow({ issue: issue('1', 'PAY-1') })).toBeUndefined();
  });
});
