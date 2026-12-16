/** Shared logic for R1–R3: an approval in these roles is now stale (requirement or code). */
import type { RiskContext } from '../context';
import type { Evidence, EvidenceKind } from '../../types';
import type { Rule } from './rule';

const LABEL: Partial<Record<EvidenceKind, string>> = {
  qa: 'QA',
  product: 'Product',
  pr: 'Tech',
  uat: 'UAT',
};

function reasonFor(e: Evidence, ctx: RiskContext): string {
  const label = LABEL[e.kind] ?? e.kind;
  if (e.staleCause === 'code') {
    const covered = e.codeBaseline.prs[0]?.headSha ?? e.codeBaseline.shas[0];
    const sha = e.staleSince?.sha ?? 'a new commit';
    return covered
      ? `${label} approval covers code ${covered}; commit ${sha} landed after it`
      : `${label} approval was given before commit ${sha}`;
  }
  const name = ctx.names?.[e.by];
  return `${label} approval${name ? ` by ${name}` : ''} covers v${e.version}; v${ctx.currentVersion} changed the requirement`;
}

export function approvalRule(id: string, kinds: readonly EvidenceKind[]): Rule {
  return {
    id,
    category: 'drift',
    evaluate(ctx) {
      const stale = ctx.evidence.filter(
        (e) =>
          kinds.includes(e.kind) &&
          e.state === 'stale' &&
          (e.staleCause === 'requirement' || e.staleCause === 'code'),
      );
      return stale.length ? { reason: stale.map((e) => reasonFor(e, ctx)).join('; ') } : null;
    },
  };
}
