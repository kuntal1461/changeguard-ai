/**
 * Project key → project id, for the Teamwork Graph space ARI (T-1501). As the viewing user, so
 * a project they cannot browse gives no id (and no teams).
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';

export interface JiraProjectsPort {
  projectId(key: string): Promise<string | undefined>;
}

export function createJiraProjects(jira: JiraRequester): JiraProjectsPort {
  return {
    async projectId(key) {
      try {
        const raw = await jira.json<{ id?: string | number }>(route`/rest/api/3/project/${key}`);
        return raw.id === undefined ? undefined : String(raw.id);
      } catch {
        return undefined;
      }
    },
  };
}
