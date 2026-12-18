/**
 * Status id → status name, for the release gate (T-1104). Jira passes the validator the target
 * status id. Settings resolve the configured name to a project's status ids as the admin.
 * A single status lookup remains available for legacy gate settings.
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';

export interface StatusNamesPort {
  statusName(id: string): Promise<string>;
}

export interface ProjectStatusesPort {
  projectStatusIds(projectKey: string, name: string): Promise<string[]>;
}

export const sameStatus = (a: string, b: string) =>
  a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ');

export function createStatusNames(jira: JiraRequester): StatusNamesPort & ProjectStatusesPort {
  return {
    async statusName(id) {
      const raw = await jira.json<{ name?: string }>(route`/rest/api/3/status/${id}`);
      return raw.name ?? '';
    },
    async projectStatusIds(projectKey, name) {
      const groups = await jira.json<Array<{ statuses?: Array<{ id?: string; name?: string }> }>>(
        route`/rest/api/3/project/${projectKey}/statuses`,
      );
      return [
        ...new Set(
          groups.flatMap((group) =>
            (group.statuses ?? []).flatMap((status) =>
              status.id && status.name && sameStatus(status.name, name) ? [status.id] : [],
            ),
          ),
        ),
      ];
    },
  };
}
