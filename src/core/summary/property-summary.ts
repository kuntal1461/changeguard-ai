/** The `changeguard` issue property (FR-22): a small summary that Jira indexes for JQL. Pure. */
import { codeDriftFor, type PathSettings } from '../code/code-drift';
import type { Assessment, CodeEvent, Evidence, EvidenceKind, IssuePropertySummary } from '../types';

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
  code: readonly CodeEvent[] = [],
  paths?: PathSettings,
): IssuePropertySummary & { qaCodeStale: 'true' | 'false' } {
  const staleRoles = [
    ...new Set(evidence.filter((e) => e.state === 'stale').map((e) => roleLabel(e.kind))),
  ];
  return {
    stale: staleRoles.length ? 'true' : 'false',
    risk: assessment?.score ?? 0,
    band: assessment?.band ?? 'Low',
    staleRoles,
    drift: [...(assessment?.drift ?? [])],
    qaCodeStale: evidence.some(
      (e) =>
        e.kind === 'qa' &&
        e.state === 'stale' &&
        (e.staleCause === 'code' || (paths && codeDriftFor(e, code, paths).stale)),
    )
      ? 'true'
      : 'false',
  };
}
