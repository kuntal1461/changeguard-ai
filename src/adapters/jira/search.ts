/**
 * JQL search and project versions, made as the caller (the project page passes an asUser
 * requester), so a user only ever sees issues they can open (T-1101, T-1106). Uses the
 * enhanced search endpoint and the existing read:jira-work scope. Also used by the Rovo / MCP
 * stale-approvals list (T-1402), which needs each fix version's released flag.
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';

export interface SearchedIssue {
  id: string;
  key: string;
  summary: string;
  status: string;
  fixVersions: string[];
  /** The fix versions with their released flag, in the same order (set by the live adapter). */
  fixVersionDetails?: Array<{ name: string; released: boolean }>;
  /** Display name, when the issue has an assignee. */
  assignee?: string;
  /** Account id of the assignee (link suggestions, T-1302). */
  assigneeAccountId?: string;
  /** Status category key: "new", "indeterminate" (in progress) or "done". */
  statusCategory?: string;
}

export interface ProjectVersion {
  id: string;
  name: string;
  released: boolean;
  archived: boolean;
  releaseDate?: string;
}

export interface SearchResult {
  issues: SearchedIssue[];
  /** True when more issues matched than `max`. */
  truncated: boolean;
}

export interface JiraSearchPort {
  search(jql: string, max: number): Promise<SearchResult>;
  projectVersions(projectKey: string): Promise<ProjectVersion[]>;
}

/** JQL string literal: double quotes, with `"` and `\` escaped. */
export const jqlString = (value: string): string =>
  `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

const PAGE = 100;
const FIELDS = ['summary', 'status', 'fixVersions', 'assignee'];

interface RawSearchIssue {
  id: string;
  key: string;
  fields?: {
    summary?: string;
    status?: { name?: string; statusCategory?: { key?: string } };
    fixVersions?: Array<{ name?: string; released?: boolean }>;
    assignee?: { displayName?: string; accountId?: string } | null;
  };
}
interface RawSearchPage {
  issues?: RawSearchIssue[];
  nextPageToken?: string;
  isLast?: boolean;
}

/** Raw search issue → SearchedIssue. Exported for tests. */
export function toSearchedIssue(raw: RawSearchIssue): SearchedIssue {
  const f = raw.fields ?? {};
  return {
    id: String(raw.id),
    key: raw.key,
    summary: f.summary ?? '',
    status: f.status?.name ?? '',
    fixVersions: (f.fixVersions ?? []).flatMap((v) => (v.name ? [v.name] : [])),
    fixVersionDetails: (f.fixVersions ?? []).flatMap((v) =>
      v.name ? [{ name: v.name, released: Boolean(v.released) }] : [],
    ),
    ...(f.assignee?.displayName ? { assignee: f.assignee.displayName } : {}),
    ...(f.assignee?.accountId ? { assigneeAccountId: f.assignee.accountId } : {}),
    ...(f.status?.statusCategory?.key ? { statusCategory: f.status.statusCategory.key } : {}),
  };
}

interface RawVersion {
  id?: string | number;
  name?: string;
  released?: boolean;
  archived?: boolean;
  releaseDate?: string;
}

/** Raw project versions → ProjectVersion[]. Exported for tests. */
export const toVersions = (raw: RawVersion[]): ProjectVersion[] =>
  raw.flatMap((v) =>
    v.name
      ? [
          {
            id: String(v.id ?? ''),
            name: v.name,
            released: Boolean(v.released),
            archived: Boolean(v.archived),
            ...(v.releaseDate ? { releaseDate: v.releaseDate } : {}),
          },
        ]
      : [],
  );

export function createJiraSearch(jira: JiraRequester): JiraSearchPort {
  return {
    async search(jql, max) {
      const issues: SearchedIssue[] = [];
      let token: string | undefined;
      for (;;) {
        const page = await jira.json<RawSearchPage>(route`/rest/api/3/search/jql`, {
          method: 'POST',
          body: {
            jql,
            fields: FIELDS,
            maxResults: Math.min(PAGE, max - issues.length),
            ...(token ? { nextPageToken: token } : {}),
          },
        });
        issues.push(...(page.issues ?? []).map(toSearchedIssue));
        token = page.nextPageToken;
        const more = !page.isLast && Boolean(token);
        if (!more) return { issues, truncated: false };
        if (issues.length >= max) return { issues: issues.slice(0, max), truncated: true };
      }
    },
    async projectVersions(projectKey) {
      return toVersions(
        await jira.json<RawVersion[]>(route`/rest/api/3/project/${projectKey}/versions`),
      );
    },
  };
}

/**
 * In-memory port for tests: JQL is not parsed; `match` decides which issues a query returns.
 * `issues` may be replaced between calls.
 */
export class FakeJiraSearch implements JiraSearchPort {
  readonly queries: string[] = [];
  constructor(
    public issues: SearchedIssue[] = [],
    private readonly versions: ProjectVersion[] = [],
    private readonly match: (jql: string, issue: SearchedIssue) => boolean = () => true,
  ) {}

  async search(jql: string, max: number): Promise<SearchResult> {
    this.queries.push(jql);
    const hits = this.issues.filter((i) => this.match(jql, i));
    return { issues: structuredClone(hits.slice(0, max)), truncated: hits.length > max };
  }

  async projectVersions(): Promise<ProjectVersion[]> {
    return structuredClone(this.versions);
  }
}
