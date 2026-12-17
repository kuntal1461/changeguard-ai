/**
 * "Notify QA" / "Ask QA to retest" (FR-18, T-0805) and "Request re-approval" (FR-23, T-1002):
 * after the user confirms, add one Jira comment, as the user, that mentions every approver whose
 * sign-off is stale and says what changed (with the editor's reason). Idempotent per requirement
 * version + code state: a second click for the same drift adds no second comment, and neither
 * does the High/Critical severity comment for the same drift (they share `notified:{issueId}`).
 */
import type { AccountId, IssueRecord } from '../core/types';
import type { TrackingDeps } from './deps';
import { currentRecord } from './open-issue';
import { commentOnStale, type NotifyOutcome, type StaleCommentDeps } from './stale-comment';

export { notificationComment, notificationKey, type NotifyOutcome } from './stale-comment';

/** `comments` must act as the user (asUser), so the comment is theirs. */
export interface NotifyDeps extends TrackingDeps, StaleCommentDeps {}

export async function notifyApprovers(
  deps: NotifyDeps,
  input: { issueId: string; accountId: AccountId },
): Promise<{ record: IssueRecord; outcome: NotifyOutcome; roles: string[] }> {
  const record = await currentRecord(deps, input.issueId);
  const { outcome, roles, version } = await commentOnStale(deps, record);
  if (outcome !== 'notified') return { record, outcome, roles };
  const saved = await deps.records.save({
    ...record,
    audit: [
      ...record.audit,
      {
        at: deps.now(),
        type: 'remediation',
        by: input.accountId,
        detail: `Asked ${roles.join(', ')} to re-check v${version} (comment added)`,
      },
    ],
  });
  return { record: saved, outcome: 'notified', roles };
}
