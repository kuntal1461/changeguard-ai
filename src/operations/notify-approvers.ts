/**
 * "Notify QA" / "Ask QA to retest" (FR-18, T-0805): after the user confirms, add one Jira
 * comment, as the user, that mentions every approver whose sign-off is stale and says what
 * changed (with the editor's reason). Idempotent per requirement version + code state: a second
 * click for the same drift adds no second comment.
 */
import type { CommentPart, JiraCommentsPort } from '../adapters/jira/comments';
import type { NotificationLog } from '../adapters/storage/notifications';
import { captureBaseline } from '../core/code/baseline';
import { coveredSince, coveredVersion } from '../core/evidence/lifecycle';
import { UNKNOWN_ACTOR } from '../core/requirement/coalesce';
import { roleLabel } from '../core/summary/property-summary';
import type { AccountId, CodeBaseline, Evidence, IssueRecord } from '../core/types';
import { copy } from '../shared/copy';
import type { TrackingDeps } from './deps';
import { currentRecord } from './open-issue';

export interface NotifyDeps extends TrackingDeps {
  /** Must act as the user (asUser), so the comment is theirs. */
  comments: JiraCommentsPort;
  notifications: NotificationLog;
}

export type NotifyOutcome = 'notified' | 'already-notified' | 'nothing-stale';

/** "v3|a1b2c3,PR41@d4e5f6": the drift the comment is about. Pure. */
export function notificationKey(version: number, code: CodeBaseline): string {
  const shas = [...code.shas].sort();
  const prs = [...code.prs].sort((a, b) => a.id - b.id).map((p) => `PR${p.id}@${p.headSha}`);
  return `v${version}|${[...shas, ...prs].join(',')}`;
}

const short = (sha: string) => sha.slice(0, 7);

/** The comment, one paragraph per stale sign-off. Pure. */
export function notificationComment(
  record: IssueRecord,
  stale: readonly Evidence[],
): CommentPart[][] {
  const latest = record.versions[record.versions.length - 1];
  const lines = stale.map((e): CommentPart[] => {
    const role = roleLabel(e.kind);
    const who: CommentPart[] = e.by && e.by !== UNKNOWN_ACTOR ? [{ mention: e.by }] : [];
    if (e.staleCause === 'code') {
      const since = coveredSince(e);
      const commits = [
        ...new Set(
          record.code.events
            .filter((c) => c.class === 'material' && c.at > since)
            .map((c) => short(c.sha)),
        ),
      ];
      return [...who, { text: copy.notifyComment.code(role, commits) }];
    }
    if (e.staleCause === 'design') return [...who, { text: copy.notifyComment.design(role) }];
    return [
      ...who,
      {
        text: copy.notifyComment.requirement(
          role,
          coveredVersion(e),
          latest?.v ?? coveredVersion(e),
          latest?.reason,
        ),
      },
    ];
  });
  return [[{ text: copy.notifyComment.intro }], ...lines, [{ text: copy.notifyComment.closing }]];
}

export async function notifyApprovers(
  deps: NotifyDeps,
  input: { issueId: string; accountId: AccountId },
): Promise<{ record: IssueRecord; outcome: NotifyOutcome; roles: string[] }> {
  const record = await currentRecord(deps, input.issueId);
  const stale = record.evidence.filter((e) => e.state === 'stale');
  const roles = [...new Set(stale.map((e) => roleLabel(e.kind)))];
  const latest = record.versions[record.versions.length - 1];
  if (!stale.length || !latest) return { record, outcome: 'nothing-stale', roles };

  const key = notificationKey(latest.v, captureBaseline(record.code));
  if (await deps.notifications.sent(record.issueId, key)) {
    return { record, outcome: 'already-notified', roles };
  }
  await deps.comments.addComment(record.issueId, notificationComment(record, stale));
  await deps.notifications.remember(record.issueId, key);
  const saved = await deps.records.save({
    ...record,
    audit: [
      ...record.audit,
      {
        at: deps.now(),
        type: 'remediation',
        by: input.accountId,
        detail: `Asked ${roles.join(', ')} to re-check v${latest.v} (comment added)`,
      },
    ],
  });
  return { record: saved, outcome: 'notified', roles };
}
