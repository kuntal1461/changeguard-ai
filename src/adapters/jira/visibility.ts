/**
 * Which issues can the caller see? One Jira call (bulk fetch, up to 100 keys) made as the
 * viewing user, so the panel never lists an issue the user has no permission to open (T-0801).
 * Keys the user cannot see (or that do not exist) come back as errors, not issues.
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';

export interface IssueVisibilityPort {
  /** The subset of `keys` the caller can see, upper-cased. Throws if Jira cannot answer. */
  visibleKeys(keys: readonly string[]): Promise<Set<string>>;
}

/** Jira's bulk fetch limit. */
export const BULK_FETCH_MAX = 100;

interface RawBulkFetch {
  issues?: Array<{ key?: string }>;
}

/** Raw bulk fetch response → visible keys. Exported for tests. */
export function toVisibleKeys(raw: RawBulkFetch): Set<string> {
  return new Set((raw.issues ?? []).flatMap((i) => (i.key ? [i.key.toUpperCase()] : [])));
}

export function createIssueVisibility(jira: JiraRequester): IssueVisibilityPort {
  return {
    async visibleKeys(keys) {
      const unique = [...new Set(keys.map((k) => k.toUpperCase()))].slice(0, BULK_FETCH_MAX);
      if (unique.length === 0) return new Set();
      return toVisibleKeys(
        await jira.json<RawBulkFetch>(route`/rest/api/3/issue/bulkfetch`, {
          method: 'POST',
          body: { issueIdsOrKeys: unique, fields: ['summary'] },
        }),
      );
    },
  };
}

/** In-memory port for tests: only `visible` keys can be seen. */
export class FakeVisibility implements IssueVisibilityPort {
  calls = 0;
  constructor(private readonly visible: ReadonlySet<string> | 'all' = 'all') {}

  async visibleKeys(keys: readonly string[]): Promise<Set<string>> {
    this.calls++;
    const upper = keys.map((k) => k.toUpperCase());
    const visible = this.visible;
    return new Set(visible === 'all' ? upper : upper.filter((k) => visible.has(k)));
  }
}
