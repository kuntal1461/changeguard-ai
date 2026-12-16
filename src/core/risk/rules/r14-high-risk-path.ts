/** R14: that code change touches a high-risk path. */
import { globToRegExp } from '../../code/paths';
import { joinList } from '../text';
import type { Rule } from './rule';

const display = (pattern: string) => pattern.replace(/\*\*$/, '').replace(/\/?\*$/, '/');

export const r14: Rule = {
  id: 'R14',
  category: 'drift',
  evaluate(ctx) {
    const files = ctx.codeDrift.filter((d) => d.drift.stale).flatMap((d) => d.drift.highRiskFiles);
    if (files.length === 0) return null;
    const patterns = ctx.highRiskPaths.filter((p) => files.some((f) => globToRegExp(p).test(f)));
    const shown = patterns.length ? patterns.map(display) : files;
    return {
      reason: `Touches high-risk ${shown.length === 1 ? 'path' : 'paths'} ${joinList(shown)}`,
    };
  },
};
