/**
 * Status id → status name, for the release gate (T-1104). Jira passes the validator the target
 * status id; the project settings store the status name. One call, made as the app.
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';

export interface StatusNamesPort {
  statusName(id: string): Promise<string>;
}

export function createStatusNames(jira: JiraRequester): StatusNamesPort {
  return {
    async statusName(id) {
      const raw = await jira.json<{ name?: string }>(route`/rest/api/3/status/${id}`);
      return raw.name ?? '';
    },
  };
}
