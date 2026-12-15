/** R16: a linked design document changed after development or QA, or the requirement changed after design review. */
import type { Rule } from './rule';

export const r16: Rule = {
  id: 'R16',
  category: 'drift',
  evaluate: (ctx) => (ctx.designDrift ? { reason: ctx.designDrift.reason } : null),
};
