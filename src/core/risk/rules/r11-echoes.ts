/** R11: a removed value still appears elsewhere (5 each, max 10). */
import { joinList } from '../text';
import type { Echo } from '../../types';
import type { Rule } from './rule';

const place = (e: Echo) =>
  e.kind === 'issue' ? (e.key ?? 'another issue') : `the ${e.title ?? 'linked page'}`;

export const r11: Rule = {
  id: 'R11',
  category: 'context',
  evaluate(ctx) {
    if (ctx.echoes.length === 0) return null;
    const values = [...new Set(ctx.echoes.map((e) => `"${e.value}"`))];
    const places = [...new Set(ctx.echoes.map(place))];
    const verb = values.length === 1 ? 'still appears' : 'still appear';
    return {
      reason: `${joinList(values)} ${verb} in ${joinList(places)}`,
      count: ctx.echoes.length,
    };
  },
};
