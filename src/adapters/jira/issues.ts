/** Issue reads and the `changeguard` issue property, behind a port so operations can be tested with a fake. */
import { route } from '@forge/api';
import { isNewer, type IssueHistory } from '../../core/evidence/history';
import type { ChangelogItem } from '../../core/evidence/status-map';
import type { RawTrackedFields } from '../../core/requirement/normalise';
import type { IssuePropertySummary } from '../../core/types';
import type { JiraRequester } from './client';

export interface IssueLink {
  key: string;
  title?: string;
  issueType: string;
  /** Link type as read from this issue, e.g. "is tested by", "blocks". */
  relation: string;
}

export interface IssueData {
  id: string;
  key: string;
  projectKey: string;
  /** Numeric project id (for the Teamwork Graph space ARI); missing in older fakes. */
  projectId?: string;
  status: string;
  issueType: string;
  tracked: RawTrackedFields;
  fixVersions: Array<{ name: string; released: boolean }>;
  links: IssueLink[];
  subtasks: Array<{ key: string; title?: string }>;
  /** The issue has a Jira security level (issue-level restriction). Missing in older fakes. */
  restricted?: boolean;
  /** The currently stored Jira index, if requested. Null means the property is absent. */
  changeguardProperty?: unknown;
}

export interface FieldInfo {
  id: string;
  name: string;
}

export interface JiraIssuesPort {
  getIssue(idOrKey: string, acFieldId?: string): Promise<IssueData>;
  /**
   * The issue's recent change history, oldest first: back to the entry `after` (the stored
   * high-water mark) when given, else the latest page. Pages back at most HISTORY_MAX_PAGES.
   */
  getChangelog(idOrKey: string, after?: string): Promise<ChangelogRead>;
  getFields(): Promise<FieldInfo[]>;
  setProperty(idOrKey: string, value: IssuePropertySummary): Promise<void>;
}

export interface ChangelogRead {
  /** Entries, oldest first. */
  histories: IssueHistory[];
  /** The read holds the issue's whole history, back to its first entry. */
  fromStart: boolean;
  /**
   * The read reaches back to `after` (an entry with id <= after) or to the start. False means
   * the page cap was hit and older entries since `after` were not read.
   */
  complete: boolean;
}

export const PROPERTY_KEY = 'changeguard';

const BASE_FIELDS = [
  'summary',
  'description',
  'components',
  'fixVersions',
  'priority',
  'labels',
  'status',
  'project',
  'issuetype',
  'issuelinks',
  'subtasks',
  'security',
];

interface RawIssue {
  id: string;
  key: string;
  properties?: Record<string, unknown>;
  fields: Record<string, unknown> & {
    status?: { name?: string };
    project?: { key?: string; id?: string | number };
    issuetype?: { name?: string };
    fixVersions?: Array<{ name?: string; released?: boolean }>;
    issuelinks?: Array<{
      type?: { inward?: string; outward?: string };
      inwardIssue?: LinkedRaw;
      outwardIssue?: LinkedRaw;
    }>;
    subtasks?: Array<{ key: string; fields?: { summary?: string } }>;
  };
}
interface LinkedRaw {
  key: string;
  fields?: { summary?: string; issuetype?: { name?: string } };
}

/** Raw Jira issue JSON → IssueData. Exported for tests. */
export function toIssueData(raw: RawIssue, acFieldId?: string): IssueData {
  const f = raw.fields;
  const links: IssueLink[] = (f.issuelinks ?? []).flatMap((l) => {
    const other = l.inwardIssue ?? l.outwardIssue;
    if (!other) return [];
    const relation = (l.inwardIssue ? l.type?.inward : l.type?.outward) ?? '';
    return [
      {
        key: other.key,
        ...(other.fields?.summary ? { title: other.fields.summary } : {}),
        issueType: other.fields?.issuetype?.name ?? '',
        relation,
      },
    ];
  });
  return {
    id: raw.id,
    key: raw.key,
    projectKey: f.project?.key ?? raw.key.split('-')[0] ?? '',
    ...(f.project?.id !== undefined ? { projectId: String(f.project.id) } : {}),
    status: f.status?.name ?? '',
    issueType: f.issuetype?.name ?? '',
    restricted: f['security'] !== undefined && f['security'] !== null,
    changeguardProperty: raw.properties?.[PROPERTY_KEY] ?? null,
    tracked: {
      summary: f['summary'],
      description: f['description'],
      acceptanceCriteria: acFieldId ? f[acFieldId] : undefined,
      components: f['components'],
      fixVersions: f['fixVersions'],
      priority: f['priority'],
      labels: f['labels'],
    },
    fixVersions: (f.fixVersions ?? []).map((v) => ({
      name: v.name ?? '',
      released: Boolean(v.released),
    })),
    links,
    subtasks: (f.subtasks ?? []).map((s) => ({
      key: s.key,
      ...(s.fields?.summary ? { title: s.fields.summary } : {}),
    })),
  };
}

export interface RawChangelogPage {
  total?: number;
  values?: Array<{
    id: string;
    created?: string;
    author?: { accountId?: string };
    items?: ChangelogItem[];
  }>;
}

const HISTORY_PAGE = 100;
/** At most this many pages (of 100) are read back per run. */
export const HISTORY_MAX_PAGES = 5;

/**
 * Read the changelog back from its newest page until an entry with id <= `after` is reached,
 * the start is reached, or HISTORY_MAX_PAGES pages were read. The endpoint returns entries
 * oldest first and at most 100 per page. Exported for tests.
 */
export async function readChangelog(
  fetchPage: (startAt: number) => Promise<RawChangelogPage>,
  after?: string,
): Promise<ChangelogRead> {
  const first = await fetchPage(0);
  const total = first.total ?? first.values?.length ?? 0;
  if (total <= HISTORY_PAGE) {
    return { histories: toHistories(first), fromStart: true, complete: true };
  }
  const pages: IssueHistory[][] = [];
  let startAt = total;
  let reached = false;
  while (startAt > 0 && !reached && pages.length < HISTORY_MAX_PAGES) {
    startAt = Math.max(0, startAt - HISTORY_PAGE);
    const page = toHistories(startAt === 0 ? first : await fetchPage(startAt));
    pages.unshift(page);
    // With no mark yet, the latest page is enough.
    reached = after === undefined || page.some((h) => !isNewer(h.id, after));
  }
  const seen = new Set<string>();
  const histories = pages.flat().filter((h) => !seen.has(h.id) && Boolean(seen.add(h.id)));
  const fromStart = startAt === 0;
  return { histories, fromStart, complete: fromStart || reached };
}

/** Raw changelog page → IssueHistory[]. Exported for tests. */
export function toHistories(page: RawChangelogPage): IssueHistory[] {
  return (page.values ?? []).map((h) => {
    const time = h.created ? Date.parse(h.created) : Number.NaN;
    return {
      id: String(h.id),
      created: Number.isNaN(time) ? (h.created ?? '') : new Date(time).toISOString(),
      ...(h.author?.accountId ? { author: h.author.accountId } : {}),
      items: h.items ?? [],
    };
  });
}

export function createJiraIssues(jira: JiraRequester): JiraIssuesPort {
  return {
    async getIssue(idOrKey, acFieldId) {
      const fields = [...BASE_FIELDS, ...(acFieldId ? [acFieldId] : [])].join(',');
      const raw = await jira.json<RawIssue>(
        route`/rest/api/3/issue/${idOrKey}?fields=${fields}&properties=${PROPERTY_KEY}`,
      );
      return toIssueData(raw, acFieldId);
    },
    getChangelog: (idOrKey, after) =>
      readChangelog(
        (startAt) =>
          jira.json<RawChangelogPage>(
            route`/rest/api/3/issue/${idOrKey}/changelog?startAt=${startAt}&maxResults=${HISTORY_PAGE}`,
          ),
        after,
      ),
    getFields: () => jira.json<FieldInfo[]>(route`/rest/api/3/field`),
    setProperty: (idOrKey, value) =>
      jira.send(route`/rest/api/3/issue/${idOrKey}/properties/${PROPERTY_KEY}`, {
        method: 'PUT',
        body: value,
      }),
  };
}
