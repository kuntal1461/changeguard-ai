import { describe, expect, it } from 'vitest';
import { propertySummary, roleLabel } from './property-summary';
import type { Assessment, Evidence } from '../types';

const ev = (kind: Evidence['kind'], state: Evidence['state']): Evidence => ({
  id: kind + state,
  kind,
  by: 'x',
  at: '2026-12-14T10:00:00Z',
  version: 1,
  codeBaseline: { shas: [], prs: [] },
  source: 's',
  state,
});
const assessment = (score: number, drift: Assessment['drift']): Assessment => ({
  version: 3,
  score,
  band: score >= 80 ? 'Critical' : 'Low',
  drift,
  rules: [],
  impact: [],
  echoes: [],
  computedAt: '2026-12-16T00:00:00Z',
});

describe('propertySummary', () => {
  it('lists stale roles and drift kinds for JQL', () => {
    expect(
      propertySummary(
        [ev('qa', 'stale'), ev('product', 'valid'), ev('uat', 'stale')],
        assessment(94, ['requirement', 'code']),
      ),
    ).toEqual({
      stale: 'true',
      risk: 94,
      band: 'Critical',
      staleRoles: ['QA', 'UAT'],
      drift: ['requirement', 'code'],
    });
  });
  it('is not stale when nothing is stale (amber and superseded do not count)', () => {
    expect(
      propertySummary([ev('qa', 'possibly-stale'), ev('qa', 'superseded')], assessment(0, [])),
    ).toMatchObject({ stale: 'false', staleRoles: [] });
  });
  it('works before any assessment', () => {
    expect(propertySummary([], undefined)).toEqual({
      stale: 'false',
      risk: 0,
      band: 'Low',
      staleRoles: [],
      drift: [],
    });
  });
  it('labels roles in plain words', () => {
    expect(
      ['dev-start', 'pr', 'qa', 'product', 'uat', 'design-review'].map((k) =>
        roleLabel(k as Evidence['kind']),
      ),
    ).toEqual(['Dev', 'Tech', 'QA', 'Product', 'UAT', 'Design']);
  });
});
