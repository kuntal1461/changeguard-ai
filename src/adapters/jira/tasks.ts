/**
 * Retest tasks (FR-19): create a Jira Task and link it "relates to" another issue.
 * Written as the user (asUser), only after the user confirms.
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';
import { toAdf, type CommentPart } from './comments';

export interface JiraTasksPort {
  /** Creates a Task in the project; returns its key. */
  createTask(
    projectKey: string,
    summary: string,
    paragraphs: CommentPart[][],
  ): Promise<{ key: string }>;
  /** Links two issues with Jira's "Relates" link type. */
  relate(fromKey: string, toKey: string): Promise<void>;
}

export const TASK_TYPE = 'Task';
export const RELATES = 'Relates';

export function createJiraTasks(jira: JiraRequester): JiraTasksPort {
  return {
    async createTask(projectKey, summary, paragraphs) {
      const res = await jira.json<{ key: string }>(route`/rest/api/3/issue`, {
        method: 'POST',
        body: {
          fields: {
            project: { key: projectKey },
            issuetype: { name: TASK_TYPE },
            summary: summary.slice(0, 250),
            description: toAdf(paragraphs),
          },
        },
      });
      return { key: res.key };
    },
    relate: (fromKey, toKey) =>
      jira.send(route`/rest/api/3/issueLink`, {
        method: 'POST',
        body: {
          type: { name: RELATES },
          inwardIssue: { key: fromKey },
          outwardIssue: { key: toKey },
        },
      }),
  };
}
