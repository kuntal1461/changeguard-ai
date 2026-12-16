/** The `changeguard` issue property (FR-22): a small summary that Jira indexes for JQL. Pure. */
import type { Assessment, Evidence, EvidenceKind, IssuePropertySummary } from '../types';

const LABELS: Record<EvidenceKind, string> = {
  'dev-start': 'Dev',
  pr: 'Tech',
  qa: 'QA',
  product: 'Product',
  uat: 'UAT',
  'design-review': 'Design',
};

export const roleLabel = (kind: EvidenceKind): string => LABELS[kind];

export function propertySummary(
  evidence: readonly Evidence[],
  assessment: Assessment | undefined,
): IssuePropertySummary {
  const staleRoles = [
    ...new Set(evidence.filter((e) => e.state === 'stale').map((e) => roleLabel(e.kind))),
  ];
  return {
    stale: staleRoles.length ? 'true' : 'false',
    risk: assessment?.score ?? 0,
    band: assessment?.band ?? 'Low',
    staleRoles,
    drift: [...(assessment?.drift ?? [])],
  };
}
