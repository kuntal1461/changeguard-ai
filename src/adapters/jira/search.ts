/**
 * JQL search (`POST /rest/api/3/search/jql`), made as the user (asUser) so a list never
 * includes an issue the user cannot open. Used by the stale-approvals list (Rovo, MCP).
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';

export interface SearchHit {
  id: string;
  key: string;
  summary: string;
  status: string;
  fixVersions: Array<{ name: string; released: boolean }>;
}

export interface JiraSearchPort {
  /** Up to `max` issues (at most 100) matching the JQL, in Jira's order. */
  search(jql: string, max: number): Promise<SearchHit[]>;
}

export const SEARCH_MAX = 100;

interface RawSearch {
  issues?: Array<{
    id: string;
    key: string;
    fields?: {
      summary?: string;
      status?: { name?: string };
      fixVersions?: Array<{ name?: string; released?: boolean }>;
    };
  }>;
}

/** Raw search response → hits. Exported for tests. */
export function toSearchHits(raw: RawSearch): SearchHit[] {
  return (raw.issues ?? []).map((i) => ({
    id: String(i.id),
    key: i.key,
    summary: i.fields?.summary ?? '',
    status: i.fields?.status?.name ?? '',
    fixVersions: (i.fields?.fixVersions ?? []).map((v) => ({
      name: v.name ?? '',
      released: Boolean(v.released),
    })),
  }));
}

export function createJiraSearch(jira: JiraRequester): JiraSearchPort {
  return {
    async search(jql, max) {
      return toSearchHits(
        await jira.json<RawSearch>(route`/rest/api/3/search/jql`, {
          method: 'POST',
          body: {
            jql,
            maxResults: Math.min(Math.max(1, max), SEARCH_MAX),
            fields: ['summary', 'status', 'fixVersions'],
          },
        }),
      );
    },
  };
}
