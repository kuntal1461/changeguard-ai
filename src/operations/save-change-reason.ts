/**
 * "Why did this change?" (FR-18, T-0805): store the editor's one-line reason on a requirement
 * version. The headline, History and the note to approvers show it. Runs as the user: the issue
 * read checks they can see it. Saving the same reason again changes nothing.
 */
import type { AccountId, IssueRecord } from '../core/types';
import { copy } from '../shared/copy';
import type { TrackingDeps } from './deps';

export const MAX_REASON_LENGTH = 300;

export interface ChangeReasonInput {
  issueId: string;
  accountId: AccountId;
  version: number;
  reason: string;
}

export type ChangeReasonOutcome = 'saved' | 'unchanged';

/** One line, trimmed, at most 300 characters. Pure. */
export const cleanReason = (reason: string): string =>
  reason.replace(/\s+/g, ' ').trim().slice(0, MAX_REASON_LENGTH);

export async function saveChangeReason(
  deps: TrackingDeps,
  input: ChangeReasonInput,
): Promise<{ record: IssueRecord; outcome: ChangeReasonOutcome }> {
  const reason = cleanReason(typeof input.reason === 'string' ? input.reason : '');
  if (!reason) throw new Error('A reason cannot be empty.');
  const issue = await deps.jira.getIssue(input.issueId);
  const record = await deps.records.load(issue.projectKey, issue.id);
  const version = record?.versions.find((v) => v.v === input.version);
  if (!record || !version) throw new Error(`No v${input.version} recorded for ${issue.key}.`);
  if (version.reason === reason) return { record, outcome: 'unchanged' };

  const saved = await deps.records.save({
    ...record,
    versions: record.versions.map((v) => (v.v === input.version ? { ...v, reason } : v)),
    audit: [
      ...record.audit,
      {
        at: deps.now(),
        type: 'version',
        by: input.accountId,
        detail: copy.tabs.reasonEntry(input.version, reason),
      },
    ],
  });
  return { record: saved, outcome: 'saved' };
}
