import { describe, expect, it } from 'vitest';
import { bandFor, scoreRisk, type ScoreConfig } from './score';
import type { RiskContext } from './context';
import type { Evidence } from '../types';
import {
  BAND_THRESHOLDS,
  EDITORIAL_ONLY_CAP,
  RULES,
  SCORE_CAP,
} from '../../shared/config/defaults';

const cfg = (weights: Record<string, number> = {}): ScoreConfig => ({
  rules: RULES,
  weights,
  cap: SCORE_CAP,
  editorialOnlyCap: EDITORIAL_ONLY_CAP,
  bands: BAND_THRESHOLDS,
});

const staleQa: Evidence = {
  id: 'e2',
  kind: 'qa',
  by: 'qa',
  at: '2026-12-14T16:05:00Z',
  version: 2,
  codeBaseline: { shas: [], prs: [] },
  source: 'status',
  state: 'stale',
  staleCause: 'requirement',
};

const ctx = (over: Partial<RiskContext> = {}): RiskContext => ({
  currentVersion: 3,
  status: 'QA Approved',
  lateStageStatuses: ['qa approved'],
  fixVersions: [{ name: '2.4', released: false }],
  evidence: [],
  requirementChanges: [],
  scopeGrowthRatio: 0.3,
  scopeGrowthMinWords: 15,
  linkedTests: [{ key: 'T-1' }, { key: 'T-2' }, { key: 'T-3' }, { key: 'T-4' }, { key: 'T-5' }],
  echoes: [],
  codeDrift: [],
  highRiskPaths: [],
  mergedOnOlderVersion: [],
  ...over,
});

describe('bandFor', () => {
  it.each([
    [0, 'Low'],
    [29, 'Low'],
    [30, 'Medium'],
    [59, 'Medium'],
    [60, 'High'],
    [79, 'High'],
    [80, 'Critical'],
    [100, 'Critical'],
  ] as const)('%i → %s', (score, band) => {
    expect(bandFor(score, BAND_THRESHOLDS)).toBe(band);
  });
});

describe('scoreRisk', () => {
  it('scores 0 with no rules when nothing drifted, even in a late stage with tests', () => {
    expect(scoreRisk(ctx(), cfg())).toEqual({ score: 0, band: 'Low', rules: [] });
  });

  it('adds drift and context rules, drift first, with per-item caps (R7: 5 tests → 12)', () => {
    const out = scoreRisk(ctx({ evidence: [staleQa] }), cfg());
    expect(out.rules.map((r) => [r.id, r.points])).toEqual([
      ['R1', 25],
      ['R7', 12],
      ['R8', 10],
      ['R9', 5],
    ]);
    expect(out).toMatchObject({ score: 52, band: 'Medium' });
  });

  it('applies project weights and hides a rule whose weight is 0', () => {
    const out = scoreRisk(ctx({ evidence: [staleQa] }), cfg({ R8: 0.75, R9: 0 }));
    expect(out.rules.map((r) => [r.id, r.points])).toEqual([
      ['R1', 25],
      ['R7', 12],
      ['R8', 8],
    ]);
    expect(out.score).toBe(45);
  });

  it('caps the score at 100', () => {
    const many = ctx({
      evidence: [
        staleQa,
        { ...staleQa, id: 'p', kind: 'product' },
        { ...staleQa, id: 'u', kind: 'uat' },
      ],
      requirementChanges: [
        {
          diff: {
            field: 'description',
            class: 'material',
            numbers: ['1 → 2'],
            conditions: ['+only'],
          },
          before: 'Max 1.',
          after: 'Max 2 only.',
        },
      ],
    });
    const out = scoreRisk(many, cfg());
    expect(out.score).toBe(100);
    expect(out.capped).toBe('max');
    expect(out.band).toBe('Critical');
  });

  it('caps at 20 when the only requirement change is editorial and no code changed', () => {
    const editorial = ctx({
      requirementChanges: [
        {
          diff: { field: 'acceptanceCriteria', acId: 'AC-1', class: 'editorial' },
          before: 'a b',
          after: 'a c',
        },
      ],
    });
    const out = scoreRisk(editorial, cfg());
    expect(out.rules.map((r) => r.id)).toEqual(['R6', 'R7', 'R8', 'R9']);
    expect(out).toMatchObject({ score: 20, band: 'Low', capped: 'editorial-only' });
  });
});
