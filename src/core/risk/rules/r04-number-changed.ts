/** R4: a number in the requirement changed. */
import { numberChange } from '../../requirement/numbers';
import { subjectBefore } from '../text';
import type { Rule } from './rule';

export const r04: Rule = {
  id: 'R4',
  category: 'drift',
  evaluate(ctx) {
    const parts: string[] = [];
    for (const { diff, before, after } of ctx.requirementChanges) {
      if (diff.class !== 'material' || !diff.numbers?.length) continue;
      for (const pair of numberChange(before, after)?.rawPairs ?? []) {
        if (pair.before && pair.after) {
          const subject = subjectBefore(before, pair.before) ?? 'A number';
          parts.push(`${subject} changed from ${pair.before} to ${pair.after}`);
        } else if (pair.after) parts.push(`New number ${pair.after} added`);
        else if (pair.before) parts.push(`Number ${pair.before} removed`);
      }
    }
    return parts.length ? { reason: parts.join('; ') } : null;
  },
};
