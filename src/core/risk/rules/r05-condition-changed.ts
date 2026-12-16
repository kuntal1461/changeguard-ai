/** R5: a condition or exception was added or removed. */
import { sentenceWith } from '../text';
import type { Rule } from './rule';

const EXCEPTION_WORDS = new Set(['except', 'exempt', 'unless']);

export const r05: Rule = {
  id: 'R5',
  category: 'drift',
  evaluate(ctx) {
    const parts: string[] = [];
    for (const { diff, before, after } of ctx.requirementChanges) {
      if (diff.class !== 'material') continue;
      for (const c of diff.conditions ?? []) {
        const added = c.startsWith('+');
        const word = c.slice(1);
        const kind = EXCEPTION_WORDS.has(word.toLowerCase()) ? 'exception' : 'condition';
        const sentence = sentenceWith(added ? after : before, word) ?? `"${word}"`;
        parts.push(
          added
            ? `New ${kind} added: ${sentence}`
            : `${kind === 'exception' ? 'Exception' : 'Condition'} removed: ${sentence}`,
        );
      }
    }
    return parts.length ? { reason: parts.join('; ') } : null;
  },
};
