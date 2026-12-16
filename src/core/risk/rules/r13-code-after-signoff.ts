/** R13: material code change after QA, product or UAT evidence. */
import { joinList, plural } from '../text';
import type { EvidenceKind } from '../../types';
import type { Rule } from './rule';

const ROLE: Partial<Record<EvidenceKind, string>> = { qa: 'QA', product: 'product', uat: 'UAT' };

export const r13: Rule = {
  id: 'R13',
  category: 'drift',
  evaluate(ctx) {
    const hits = ctx.codeDrift.filter((d) => d.drift.stale);
    if (hits.length === 0) return null;
    const roles = [...new Set(hits.map((d) => ROLE[d.evidence.kind] ?? d.evidence.kind))];
    const files = new Set(hits.flatMap((d) => d.drift.files));
    const unknown = hits.some((d) => d.drift.unknownFiles);
    const detail =
      unknown && files.size === 0
        ? 'files unknown'
        : plural(files.size, 'file') + (unknown ? ' plus unknown files' : '');
    return { reason: `Material code change after ${joinList(roles)} sign-off (${detail})` };
  },
};
