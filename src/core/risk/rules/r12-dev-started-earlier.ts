/** R12: development started on an earlier requirement version (0 points; informs the developer). */
import type { Rule } from './rule';

export const r12: Rule = {
  id: 'R12',
  category: 'context',
  evaluate(ctx) {
    const material = ctx.requirementChanges.some((c) => c.diff.class === 'material');
    const dev = ctx.evidence
      .filter((e) => e.kind === 'dev-start' && e.version < ctx.currentVersion)
      .sort((a, b) => b.version - a.version)[0];
    return material && dev
      ? { reason: `Development started on v${dev.version}; the developer is notified` }
      : null;
  },
};
