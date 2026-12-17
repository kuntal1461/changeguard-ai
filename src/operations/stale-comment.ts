/**
 * The comment that tells stale approvers what changed (FR-18, FR-21, FR-23): one paragraph per
 * stale sign-off with an @mention, the cause (story versions and the editor's reason, or the new
 * commits) and what to do next. Written once per requirement version + code state through
 * `notified:{issueId}`, whether it came from "Request re-approval" (as the user, after they
 * confirm) or from the High/Critical severity policy (as the app). Shared by both, so the same
 * drift never gets two comments.
 */
import type { CommentPart, JiraCommentsPort } from '../adapters/jira/comments';
import type { NotificationLog } from '../adapters/storage/notifications';
import { captureBaseline } from '../core/code/baseline';
import { coveredSince, coveredVersion } from '../core/evidence/lifecycle';
import { UNKNOWN_ACTOR } from '../core/requirement/coalesce';
import { roleLabel } from '../core/summary/property-summary';
import type { CodeBaseline, Evidence, IssueRecord } from '../core/types';
import { copy } from '../shared/copy';

export interface StaleCommentDeps {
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
  intro: string = copy.notifyComment.intro,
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
  return [[{ text: intro }], ...lines, [{ text: copy.notifyComment.closing }]];
}

/** Stale sign-offs and their role names. Pure. */
export function staleSignOffs(record: IssueRecord): { stale: Evidence[]; roles: string[] } {
  const stale = record.evidence.filter((e) => e.state === 'stale');
  return { stale, roles: [...new Set(stale.map((e) => roleLabel(e.kind)))] };
}

/** Add the comment once per version + code state. Does not touch the record. */
export async function commentOnStale(
  deps: StaleCommentDeps,
  record: IssueRecord,
  intro?: string,
): Promise<{ outcome: NotifyOutcome; roles: string[]; version?: number }> {
  const { stale, roles } = staleSignOffs(record);
  const latest = record.versions[record.versions.length - 1];
  if (!stale.length || !latest) return { outcome: 'nothing-stale', roles };

  const key = notificationKey(latest.v, captureBaseline(record.code));
  if (await deps.notifications.sent(record.issueId, key)) {
    return { outcome: 'already-notified', roles, version: latest.v };
  }
  await deps.comments.addComment(record.issueId, notificationComment(record, stale, intro));
  await deps.notifications.remember(record.issueId, key);
  return { outcome: 'notified', roles, version: latest.v };
}
