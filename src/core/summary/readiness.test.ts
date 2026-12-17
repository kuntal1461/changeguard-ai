import { describe, expect, it } from 'vitest';
import { releaseReadiness, type StaleItem } from './readiness';

const v24 = { name: '2.4', released: false };
const v23 = { name: '2.3', released: true };

const items: StaleItem[] = [
  { fixVersions: [v24], band: 'Critical', drift: ['requirement'], staleRoles: ['QA'] },
  { fixVersions: [v24], band: 'High', drift: ['code'], staleRoles: ['QA', 'Product'] },
  { fixVersions: [v24, v23], band: 'Medium', drift: ['requirement', 'code'], staleRoles: ['QA'] },
];

describe('releaseReadiness', () => {
  it('counts stale issues in release 2.4 by band, drift type and role', () => {
    const [r] = releaseReadiness(items);
    expect(r).toEqual({
      fixVersion: '2.4',
      staleIssues: 3,
      blocking: 2,
      byBand: { Low: 0, Medium: 1, High: 1, Critical: 1 },
      byDrift: { requirement: 2, code: 2, design: 0 },
      byRole: { QA: 3, Product: 1 },
      ready: false,
    });
  });

  it('skips released versions unless asked for', () => {
    expect(releaseReadiness(items).map((r) => r.fixVersion)).toEqual(['2.4']);
    expect(releaseReadiness(items, ['2.3']).map((r) => r.fixVersion)).toEqual(['2.3', '2.4']);
  });

  it('a requested version with no stale issues is ready', () => {
    expect(releaseReadiness([], ['2.5'])[0]).toMatchObject({
      fixVersion: '2.5',
      ready: true,
      staleIssues: 0,
    });
  });
});
