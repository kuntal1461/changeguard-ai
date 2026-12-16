/**
 * Step 9 (FR-15, architecture.md "Scoring"): sum of fired rules' points × project weight,
 * capped at 100; capped at 20 when the only requirement change is editorial and there is no
 * material code change. Context rules (R7–R9, R11, R12) count only when a drift rule fired,
 * so an untouched issue scores 0. Drift rules are listed first, then context rules. Pure.
 */
import type { Band, RuleHit } from '../types';
import type { RiskContext } from './context';
import { RULE_REGISTRY, type Rule } from './rules';

export interface RuleSpec {
  id: string;
  points: number;
  /** For per-item rules: the maximum before weighting. */
  max?: number;
}

export interface ScoreConfig {
  rules: readonly RuleSpec[];
  /** Rule id → weight (default 1). A weight of 0 hides the rule. */
  weights: Readonly<Record<string, number>>;
  cap: number;
  editorialOnlyCap: number;
  /** Lower bound of each band, highest first. */
  bands: ReadonlyArray<{ band: Band; min: number }>;
}

export interface ScoreResult {
  score: number;
  band: Band;
  rules: RuleHit[];
  /** Set when a cap lowered the sum. */
  capped?: 'max' | 'editorial-only';
}

export function bandFor(score: number, bands: ScoreConfig['bands']): Band {
  return bands.find((b) => score >= b.min)?.band ?? 'Low';
}

export function scoreRisk(
  ctx: RiskContext,
  cfg: ScoreConfig,
  registry: readonly Rule[] = RULE_REGISTRY,
): ScoreResult {
  const specs = new Map(cfg.rules.map((r) => [r.id, r]));
  const fired = registry
    .map((rule) => ({ rule, result: rule.evaluate(ctx) }))
    .filter((f): f is { rule: Rule; result: NonNullable<typeof f.result> } => f.result !== null);

  if (!fired.some((f) => f.rule.category === 'drift')) {
    return { score: 0, band: bandFor(0, cfg.bands), rules: [] };
  }

  const hits: RuleHit[] = [];
  for (const category of ['drift', 'context'] as const) {
    for (const { rule, result } of fired.filter((f) => f.rule.category === category)) {
      const spec = specs.get(rule.id);
      if (!spec) continue;
      const weight = cfg.weights[rule.id] ?? 1;
      if (weight === 0) continue;
      const base =
        result.count === undefined
          ? spec.points
          : Math.min(spec.points * result.count, spec.max ?? Infinity);
      hits.push({ id: rule.id, points: Math.round(base * weight), reason: result.reason });
    }
  }

  const sum = hits.reduce((t, h) => t + h.points, 0);
  const editorialOnly =
    !ctx.requirementChanges.some((c) => c.diff.class === 'material') &&
    !ctx.codeDrift.some((d) => d.drift.stale) &&
    !ctx.evidence.some((e) => e.state === 'stale');
  let score = Math.min(sum, cfg.cap);
  let capped: ScoreResult['capped'] = sum > cfg.cap ? 'max' : undefined;
  if (editorialOnly && score > cfg.editorialOnlyCap) {
    score = cfg.editorialOnlyCap;
    capped = 'editorial-only';
  }
  return { score, band: bandFor(score, cfg.bands), rules: hits, ...(capped ? { capped } : {}) };
}
