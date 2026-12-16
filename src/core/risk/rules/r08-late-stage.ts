/** R8: the issue is in a late-stage status. */
import type { Rule } from './rule';

export const r08: Rule = {
  id: 'R8',
  category: 'context',
  evaluate: (ctx) =>
    ctx.lateStageStatuses.includes(ctx.status.toLowerCase())
      ? { reason: `Issue is in ${ctx.status}` }
      : null,
};
