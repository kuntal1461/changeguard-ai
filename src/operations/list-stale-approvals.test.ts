import { describe, expect, it } from 'vitest';
import { agentWorld, SITE } from '../../test/fixtures/agent';
import { jqlString, listStaleApprovals, staleJql } from './list-stale-approvals';

const hit = (id: string, key: string, summary: string) => ({
  id,
  key,
  summary,
  status: 'QA Approved',
  fixVersions: ['2.4'],
  fixVersionDetails: [{ name: '2.4', released: false }],
});

describe('staleJql', () => {
  it('filters on the indexed issue property, escaping values', () => {
    expect(
      staleJql({ projectKey: 'PAY', fixVersion: '2.4', band: 'High', driftType: 'code' }),
    ).toBe(
      'project = "PAY" AND changeguardStale = "true" AND fixVersion = "2.4" AND changeguardBand = "High" AND changeguardDrift = "code" ORDER BY changeguardRisk DESC',
    );
    expect(jqlString('a"b\\c')).toBe('"a\\"b\\\\c"');
  });
});

describe('listStaleApprovals', () => {
  it('answers "Is release 2.4 ready?": two stale stories, sorted by risk, by drift type', async () => {
    const world = await agentWorld();
    world.search.issues = [
      hit('10118', 'PAY-118', 'Round limit checks'),
      hit('10102', 'PAY-102', 'Payment limit'),
    ];
    const out = await listStaleApprovals(
      { search: world.search, records: world.deps.records },
      { projectKey: 'pay', fixVersion: '2.4', siteUrl: SITE },
    );
    expect(world.search.queries[0]).toContain('fixVersion = "2.4"');
    expect(out.issues.map((i) => [i.issue.key, i.score, i.band, i.drift])).toEqual([
      ['PAY-102', 94, 'Critical', ['requirement']],
      ['PAY-118', 76, 'High', ['code']],
    ]);
    expect(out.issues[0]).toMatchObject({
      staleRoles: ['QA'],
      approvedVersions: [2],
      currentVersion: 3,
    });
    expect(out.issues[0]!.issue.url).toBe(`${SITE}/browse/PAY-102`);
    expect(out.releaseReadiness).toEqual([
      expect.objectContaining({
        fixVersion: '2.4',
        ready: false,
        staleIssues: 2,
        blocking: 2,
        byDrift: { requirement: 1, code: 1, design: 0 },
      }),
    ]);
  });

  it('skips issues without a stored record and those no longer stale', async () => {
    const world = await agentWorld();
    world.search.issues = [hit('999', 'PAY-999', 'Unknown')];
    const out = await listStaleApprovals(
      { search: world.search, records: world.deps.records, log: (m) => world.log.push(m) },
      { projectKey: 'PAY' },
    );
    expect(out.issues).toEqual([]);
    expect(world.log.join()).toContain('PAY-999');
  });

  it('filters by drift type on the record as well as in JQL', async () => {
    const world = await agentWorld();
    world.search.issues = [hit('10118', 'PAY-118', 'x'), hit('10102', 'PAY-102', 'y')];
    const out = await listStaleApprovals(
      { search: world.search, records: world.deps.records },
      { projectKey: 'PAY', driftType: 'code' },
    );
    expect(out.issues.map((i) => i.issue.key)).toEqual(['PAY-118']);
  });
});
