/** R10: requirement text grew by more than 30% and by at least N words (scope growth). */
import type { Rule } from './rule';

export const r10: Rule = {
  id: 'R10',
  category: 'drift',
  evaluate(ctx) {
    const w = ctx.textWords;
    if (!w || w.before === 0) return null;
    const growth = (w.after - w.before) / w.before;
    if (growth <= ctx.scopeGrowthRatio || w.after - w.before < ctx.scopeGrowthMinWords) return null;
    return {
      reason: `Requirement text grew by ${Math.round(growth * 100)}% (from ${w.before} to ${w.after} words)`,
    };
  },
};
