/** R9: the fix version is unreleased. */
import { joinList } from '../text';
import type { Rule } from './rule';

export const r09: Rule = {
  id: 'R9',
  category: 'context',
  evaluate(ctx) {
    const open = ctx.fixVersions.filter((v) => !v.released).map((v) => v.name);
    if (open.length === 0) return null;
    return {
      reason:
        open.length === 1
          ? `Fix version ${open[0]} is unreleased`
          : `Fix versions ${joinList(open)} are unreleased`,
    };
  },
};
