/**
 * Severity policy (FR-21, T-0903, design.md "Notification policy"):
 *   Low → panel only; Medium → + the JQL flag (the `changeguard` issue property);
 *   High and Critical → + one comment that mentions the stale approvers.
 * The comment is written by the background paths (issue trigger, code webhook) as the app, once
 * per requirement version + code state: it shares `notified:{issueId}` with "Request re-approval",
 * so repeating an edit, or a person asking too, never adds a second comment for the same drift.
 *
 * Because CLAUDE.md also says Jira writes follow a user's confirmation, the automatic comment is
 * a project setting (`autoCommentHighRisk` in `config:{projectKey}`) that is OFF by default.
 * A project admin switches it on; until then High/Critical behave like Medium.
 */
import type { Band, IssueRecord, ProjectConfig } from '../core/types';
import { copy } from '../shared/copy';
import type { TrackingDeps } from './deps';
import { commentOnStale, staleSignOffs } from './stale-comment';

/** Settings this policy adds to `config:{projectKey}` (read merged over the defaults). */
export interface SeverityPolicySettings {
  /** Comment automatically when an issue becomes High or Critical stale. Default off. */
  autoCommentHighRisk?: boolean;
}

export type ProjectConfigWithPolicy = ProjectConfig & SeverityPolicySettings;

export const COMMENT_BANDS: readonly Band[] = ['High', 'Critical'];

/** What each band does. Pure. */
export function severityActions(band: Band): { panel: true; jqlFlag: boolean; comment: boolean } {
  return { panel: true, jqlFlag: band !== 'Low', comment: COMMENT_BANDS.includes(band) };
}

/** Should the background path comment now? Pure. */
export function wantsAutoComment(record: IssueRecord, project: ProjectConfigWithPolicy): boolean {
  const band = record.assessment?.band;
  return (
    project.autoCommentHighRisk === true &&
    band !== undefined &&
    severityActions(band).comment &&
    staleSignOffs(record).stale.length > 0
  );
}

/**
 * Apply the policy after a re-assessment. Never throws: a failed comment is logged and the
 * next change tries again (the key is remembered only after the comment is added).
 */
export async function applySeverityPolicy(
  deps: TrackingDeps,
  record: IssueRecord,
  project: ProjectConfigWithPolicy,
): Promise<IssueRecord> {
  if (!deps.autoNotify || !wantsAutoComment(record, project)) return record;
  try {
    const band = record.assessment!.band;
    const { outcome, roles, version } = await commentOnStale(
      deps.autoNotify,
      record,
      copy.notifyComment.autoIntro(band),
    );
    if (outcome !== 'notified') return record;
    deps.log?.(`ChangeGuard ${record.issueKey}: ${band} risk, commented to ${roles.join(', ')}`);
    return await deps.records.save({
      ...record,
      audit: [
        ...record.audit,
        {
          at: deps.now(),
          type: 'remediation',
          detail: `${band} risk: asked ${roles.join(', ')} to re-check v${version} (automatic comment)`,
        },
      ],
    });
  } catch (err) {
    deps.log?.(
      `ChangeGuard ${record.issueKey}: severity comment not added (${err instanceof Error ? err.message : String(err)})`,
    );
    return record;
  }
}
