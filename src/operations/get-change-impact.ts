/**
 * What changed for one issue, as the viewing user may see it (T-0801, FR-17). Brings the record
 * up to date (openIssue's catch-up), then removes impact items and echoes that point at issues
 * the user cannot open. The panel, Rovo and MCP all read the issue through here.
 */
import type { IssueVisibilityPort } from '../adapters/jira/visibility';
import type { Assessment, IssueRecord } from '../core/types';
import type { TrackingDeps } from './deps';
import { currentRecord } from './open-issue';

export interface ChangeImpactDeps extends TrackingDeps {
  /** Must act as the viewing user (asUser). */
  visibility: IssueVisibilityPort;
}

export interface ChangeImpact {
  /** The record, with only the impact items and echoes the user can see. */
  record: IssueRecord;
  /** How many items were left out because the user cannot see them. */
  hidden: number;
}

/** Issue keys the assessment points at (impact items and issue echoes). */
export function linkedKeys(assessment: Assessment | undefined): string[] {
  if (!assessment) return [];
  const keys = [
    ...assessment.impact.flatMap((i) => (i.key ? [i.key] : [])),
    ...assessment.echoes.flatMap((e) => (e.kind === 'issue' && e.key ? [e.key] : [])),
  ];
  return [...new Set(keys.map((k) => k.toUpperCase()))];
}

/** Keep only what the user can see. Items without an issue key (files, pages) stay. Pure. */
export function withoutHidden(record: IssueRecord, visible: ReadonlySet<string>): ChangeImpact {
  const a = record.assessment;
  if (!a) return { record, hidden: 0 };
  const canSee = (key: string | undefined) => key === undefined || visible.has(key.toUpperCase());
  const impact = a.impact.filter((i) => canSee(i.key));
  const echoes = a.echoes.filter((e) => e.kind !== 'issue' || canSee(e.key));
  const hidden = a.impact.length - impact.length + (a.echoes.length - echoes.length);
  return { record: { ...record, assessment: { ...a, impact, echoes } }, hidden };
}

export async function getChangeImpact(
  deps: ChangeImpactDeps,
  issueId: string,
): Promise<ChangeImpact> {
  const record = await currentRecord(deps, issueId);
  const keys = linkedKeys(record.assessment);
  let visible = new Set<string>();
  if (keys.length) {
    try {
      visible = await deps.visibility.visibleKeys(keys);
    } catch (err) {
      // Fail closed: when Jira cannot say what the user may see, show no linked issues.
      deps.log?.(
        `ChangeGuard ${record.issueKey}: visibility check failed (${err instanceof Error ? err.message : String(err)})`,
      );
    }
  }
  return withoutHidden(record, visible);
}
