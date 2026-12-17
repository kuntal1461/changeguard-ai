/**
 * The issue's stored record, read-only (T-0902 glance). The issue is fetched as the viewing user
 * first, so someone who cannot open the issue gets nothing. Unlike the panel's currentRecord it
 * never records or re-assesses: the glance renders next to the panel, and only one of them
 * should catch up a missed edit.
 */
import type { IssueRecord } from '../core/types';
import type { TrackingDeps } from './deps';

export async function getStoredRecord(
  deps: Pick<TrackingDeps, 'jira' | 'records'>,
  issueId: string,
): Promise<IssueRecord | undefined> {
  const issue = await deps.jira.getIssue(issueId);
  return deps.records.load(issue.projectKey, issue.id);
}
