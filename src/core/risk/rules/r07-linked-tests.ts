/** R7: linked test issues exist (3 each, max 12); only tests covering changed AC items when tests name AC ids. */
import { plural } from '../text';
import type { Rule } from './rule';

export const r07: Rule = {
  id: 'R7',
  category: 'context',
  evaluate(ctx) {
    const changedAc = new Set(
      ctx.requirementChanges
        .filter((c) => c.diff.acId && c.diff.class !== 'cosmetic')
        .map((c) => c.diff.acId!),
    );
    const tests = ctx.linkedTests.filter(
      (t) => changedAc.size === 0 || !t.covers?.length || t.covers.some((id) => changedAc.has(id)),
    );
    if (tests.length === 0) return null;
    return {
      reason: `${plural(tests.length, 'linked test')} (${tests.map((t) => t.key).join(', ')})`,
      count: tests.length,
    };
  },
};
