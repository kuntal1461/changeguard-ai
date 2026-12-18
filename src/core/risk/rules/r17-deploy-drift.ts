/** R17: deployed code includes commits not covered by QA evidence. */
import { plural } from '../text';
import type { Rule } from './rule';

export const r17: Rule = {
  id: 'R17',
  category: 'drift',
  evaluate(ctx) {
    const shas = ctx.deploymentDrift?.shas ?? [];
    if (shas.length === 0) return null;
    const lead = ctx.deploymentDrift?.inferred
      ? 'Deployed code may include'
      : 'Deployed code includes';
    return {
      reason: `${lead} ${plural(shas.length, 'commit')} not covered by the QA sign-off (${shas.join(', ')})`,
    };
  },
};
