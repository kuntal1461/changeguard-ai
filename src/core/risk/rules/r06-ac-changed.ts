/** R6: acceptance criteria changed (material or editorial; cosmetic edits do not count). */
import { joinList } from '../text';
import type { Rule } from './rule';

export const r06: Rule = {
  id: 'R6',
  category: 'drift',
  evaluate(ctx) {
    const parts = ctx.requirementChanges
      .filter((c) => c.diff.field === 'acceptanceCriteria' && c.diff.class !== 'cosmetic')
      .map(({ diff, before, after }) => {
        if (!diff.acId) return 'the criteria text changed';
        const what = before === '' ? 'added' : after === '' ? 'removed' : 'changed';
        return `${diff.acId} ${what}`;
      });
    return parts.length ? { reason: `Acceptance criteria changed: ${joinList(parts)}` } : null;
  },
};
