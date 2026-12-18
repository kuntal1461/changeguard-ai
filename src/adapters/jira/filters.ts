/**
 * Saved filters (T-0904, FR-49): find the user's own filters and create one. As the user
 * (asUser): the filter belongs to them. GET uses read:jira-work, POST uses write:jira-work.
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';

export interface SavedFilter {
  id: string;
  name: string;
  jql?: string;
  viewUrl?: string;
}

export interface JiraFiltersPort {
  /** Filters the caller owns. */
  myFilters(): Promise<SavedFilter[]>;
  createFilter(filter: { name: string; jql: string; description: string }): Promise<SavedFilter>;
  updateFilter(
    id: string,
    filter: { name: string; jql: string; description: string },
  ): Promise<SavedFilter>;
}

interface RawFilter {
  id?: string | number;
  name?: string;
  jql?: string;
  viewUrl?: string;
}

/** Raw filter JSON → SavedFilter. Exported for tests. */
export const toSavedFilter = (raw: RawFilter): SavedFilter => ({
  id: String(raw.id ?? ''),
  name: raw.name ?? '',
  ...(raw.jql ? { jql: raw.jql } : {}),
  ...(raw.viewUrl ? { viewUrl: raw.viewUrl } : {}),
});

export function createJiraFilters(jira: JiraRequester): JiraFiltersPort {
  return {
    async myFilters() {
      const raw = await jira.json<RawFilter[]>(
        route`/rest/api/3/filter/my?includeFavourites=false&expand=jql`,
      );
      return (Array.isArray(raw) ? raw : []).map(toSavedFilter);
    },
    async createFilter(filter) {
      return toSavedFilter(
        await jira.json<RawFilter>(route`/rest/api/3/filter`, { method: 'POST', body: filter }),
      );
    },
    async updateFilter(id, filter) {
      return toSavedFilter(
        await jira.json<RawFilter>(route`/rest/api/3/filter/${id}`, {
          method: 'PUT',
          body: filter,
        }),
      );
    },
  };
}
