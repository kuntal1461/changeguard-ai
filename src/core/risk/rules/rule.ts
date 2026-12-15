/** A risk rule: reads the context, returns why it fired (and a count for per-item rules) or null. */
import type { RiskContext } from '../context';

/** Drift rules say what changed; context rules only add weight once some drift rule fired. */
export type RuleCategory = 'drift' | 'context';

export interface RuleResult {
  reason: string;
  /** For per-item rules (R7, R11): points × count, up to the rule's max. */
  count?: number;
}

export interface Rule {
  id: string;
  category: RuleCategory;
  evaluate(ctx: RiskContext): RuleResult | null;
}
