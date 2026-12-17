import { describe, expect, it } from 'vitest';
import { staleRow, versionCards, type StaleRow } from '../../operations/get-release-readiness';
import { pay102TwoStale, pay118Assessed } from '../../../test/fixtures/records';
import {
  cardView,
  filterOptions,
  filterRows,
  NO_FILTERS,
  NO_VERSION,
  shortTime,
  sortRows,
} from './view-model';

const issue = (id: string, key: string, fixVersions: string[]) => ({
  id,
  key,
  summary: key,
  status: 'QA Approved',
  fixVersions,
});

const rows: StaleRow[] = [
  staleRow({ issue: issue('10118', 'PAY-118', ['2.4']), record: pay118Assessed() })!,
  staleRow({ issue: issue('10102', 'PAY-102', ['2.4']), record: pay102TwoStale() })!,
];
const VERSIONS = [
  { id: '2', name: '2.4', released: false, archived: false },
  { id: '3', name: '2.5', released: false, archived: false },
  { id: '4', name: '2.6', released: false, archived: true },
];

describe('cardView', () => {
  it('reads like the design: "Release 2.4: 3 stale approvals (2 requirement, 1 code), 2 Critical, 1 High"', () => {
    const [c24, c25] = versionCards(VERSIONS, rows).map(cardView);
    expect(c24).toEqual({
      name: '2.4',
      headline: 'Release 2.4: 3 stale approvals (2 requirement, 1 code), 2 Critical, 1 High',
      lines: ['2 issues affected', 'By role: QA 2, Product 1', 'By risk: Critical 2, High 1'],
      appearance: 'error',
    });
    expect(c25).toEqual({
      name: '2.5',
      headline: 'Release 2.5: no stale approvals',
      lines: ['Every sign-off in this release matches the current story and code.'],
      appearance: 'success',
    });
  });
});

describe('stale table filters', () => {
  it('filters by version, band, role and drift type', () => {
    const keys = (f: Partial<typeof NO_FILTERS>) =>
      filterRows(rows, { ...NO_FILTERS, ...f }).map((r) => r.key);
    expect(keys({})).toEqual(['PAY-118', 'PAY-102']);
    expect(keys({ band: 'Critical' })).toEqual(['PAY-102']);
    expect(keys({ role: 'Product' })).toEqual(['PAY-102']);
    expect(keys({ drift: 'code' })).toEqual(['PAY-118']);
    expect(keys({ version: '2.5' })).toEqual([]);
    expect(keys({ version: NO_VERSION })).toEqual([]);
    expect(keys({ version: '2.4', band: 'High', role: 'QA', drift: 'code' })).toEqual(['PAY-118']);
  });

  it('offers only choices that occur', () => {
    const o = filterOptions(rows, versionCards(VERSIONS, rows));
    expect(o.version.map((x) => x.value)).toEqual(['', '2.4', '2.5']);
    expect(o.band.map((x) => x.value)).toEqual(['', 'Critical', 'High']);
    expect(o.role.map((x) => x.value)).toEqual(['', 'QA', 'Product']);
    expect(o.drift.map((x) => x.label)).toEqual(['Any', 'story', 'code']);
  });

  it('sorts by risk, highest first', () => {
    expect(sortRows(rows).map((r) => r.key)).toEqual(['PAY-102', 'PAY-118']);
  });

  it('formats times in UTC', () => {
    expect(shortTime('2026-12-15T10:40:00Z')).toBe('15 Dec 2026, 10:40');
    expect(shortTime(undefined)).toBe('');
  });
});
