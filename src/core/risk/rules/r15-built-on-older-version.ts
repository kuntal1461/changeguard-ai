/** R15: merged implementation was built against an older requirement version. */
import type { Rule } from './rule';

export const r15: Rule = {
  id: 'R15',
  category: 'drift',
  evaluate(ctx) {
    if (ctx.mergedOnOlderVersion.length === 0) return null;
    return {
      reason: ctx.mergedOnOlderVersion
        .map(
          (m) =>
            `PR #${m.pr} was merged while the requirement was at v${m.version}; it is now v${ctx.currentVersion}`,
        )
        .join('; '),
    };
  },
};
