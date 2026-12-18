/**
 * Retest tasks (T-1001): create a Task and link it to the story and test with "Relates". Written as the
 * user (asUser), so the task is theirs and Jira checks they may create issues and links.
 * Uses the existing write:jira-work scope.
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';
import { toAdf, type CommentPart } from './comments';

export interface NewTask {
  projectKey: string;
  summary: string;
  /** Paragraphs of the description. */
  description: CommentPart[][];
}

export interface JiraTasksPort {
  /** Creates a Task; returns its key. */
  createTask(task: NewTask): Promise<{ key: string }>;
  /** Links two issues with "Relates"; Jira treats repeated requests as successful. */
  linkRelates(fromKey: string, toKey: string): Promise<void>;
}

export const TASK_TYPE = 'Task';
export const RELATES_LINK = 'Relates';

/** The create-issue body. Exported for tests. */
export const taskBody = (task: NewTask) => ({
  fields: {
    project: { key: task.projectKey },
    issuetype: { name: TASK_TYPE },
    summary: task.summary.slice(0, 250),
    description: toAdf(task.description),
  },
});

export function createJiraTasks(jira: JiraRequester): JiraTasksPort {
  return {
    async createTask(task) {
      const res = await jira.json<{ key: string }>(route`/rest/api/3/issue`, {
        method: 'POST',
        body: taskBody(task),
      });
      return { key: String(res.key) };
    },
    linkRelates: (fromKey, toKey) =>
      jira.send(route`/rest/api/3/issueLink`, {
        method: 'POST',
        body: {
          type: { name: RELATES_LINK },
          inwardIssue: { key: fromKey },
          outwardIssue: { key: toKey },
        },
      }),
  };
}
