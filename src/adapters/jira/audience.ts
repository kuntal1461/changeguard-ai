/**
 * Who may read a published finding (T-1502): the Atlassian accounts Jira says can browse the
 * issue, read as the app from the background paths only.
 *
 * - `GET /rest/api/3/user/viewissue/search?issueKey=` (scope `read:jira-user`; the app needs the
 *   "Browse users and groups" global permission). Jira applies project permissions and issue
 *   security. It only looks at the first 1,000 users of the site, so on bigger sites some
 *   readers are left out: that hides a finding from someone, never shows it to someone extra.
 * - Only active Atlassian accounts count (no apps, no customers).
 * - `GET /rest/api/3/serverInfo` for the site URL the object links to (no scope needed).
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';

/** Jira examines at most the first 1,000 users per call. */
const WINDOW = 1000;

export interface IssueAudiencePort {
  /** Account ids that can browse the issue. Throws if Jira cannot answer. */
  readers(issueKey: string): Promise<string[]>;
  /** Site base URL, e.g. https://example.atlassian.net. Throws if Jira cannot answer. */
  siteUrl(): Promise<string>;
}

interface RawUser {
  accountId?: string;
  accountType?: string;
  active?: boolean;
}

/** Raw user list → active Atlassian account ids, unique. Exported for tests. */
export function toReaders(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const ids = (raw as RawUser[]).flatMap((u) =>
    u && typeof u.accountId === 'string' && u.accountType === 'atlassian' && u.active !== false
      ? [u.accountId]
      : [],
  );
  return [...new Set(ids)];
}

export function createIssueAudience(jira: JiraRequester): IssueAudiencePort {
  return {
    async readers(issueKey) {
      return toReaders(
        await jira.json<unknown>(
          route`/rest/api/3/user/viewissue/search?issueKey=${issueKey}&startAt=0&maxResults=${WINDOW}`,
        ),
      );
    },
    async siteUrl() {
      const info = await jira.json<{ baseUrl?: unknown }>(route`/rest/api/3/serverInfo`);
      if (typeof info.baseUrl !== 'string' || !info.baseUrl) throw new Error('no site URL');
      return info.baseUrl.replace(/\/+$/, '');
    },
  };
}

/** In-memory port for tests: readers per issue key; a missing key throws like a 404. */
export class FakeAudience implements IssueAudiencePort {
  calls = 0;
  constructor(
    readonly byIssue: Map<string, string[]> = new Map(),
    readonly url = 'https://example.atlassian.net',
  ) {}

  async readers(issueKey: string): Promise<string[]> {
    this.calls++;
    const list = this.byIssue.get(issueKey);
    if (!list) throw new Error(`Jira 404 on ${issueKey}`);
    return [...list];
  }

  async siteUrl(): Promise<string> {
    return this.url;
  }
}
