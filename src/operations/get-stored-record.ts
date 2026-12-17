/**
 * The issue's stored record, read-only (T-0902 glance). The issue is fetched as the viewing user
 * first, so someone who cannot open the issue gets nothing. Unlike the panel's currentRecord it
 * never records or re-assesses: the glance renders next to the panel, and only one of them
 * should catch up a missed edit.
 */
import type { IssueRecord } from '../core/types';
import type { JiraIssuesPort } from '../adapters/jira/issues';
import type { RecordStore } from '../adapters/storage/records';

export async function getStoredRecord(
  deps: { jira: Pick<JiraIssuesPort, 'getIssue'>; records: Pick<RecordStore, 'load'> },
  issueId: string,
): Promise<IssueRecord | undefined> {
  const issue = await deps.jira.getIssue(issueId);
  return deps.records.load(issue.projectKey, issue.id);
}
