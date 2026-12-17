/**
 * The project page's "Code connection" tab (T-1301, T-1302; FR-42, FR-43): repository health
 * from what the webhook recorded, the web trigger URL for the setup steps (project admins only;
 * the URL token is never read or shown), and link suggestions for unlinked commits and PRs.
 *
 * Suggestions are scored only against issues the viewer can open: the candidates come from a
 * JQL search made AS THE USER. Unlinked changes without a suggestion for this project are not
 * shown. Reads only; nothing is written.
 */
import type { ProjectPermissionsPort } from '../adapters/jira/permissions';
import { jqlString, type JiraSearchPort } from '../adapters/jira/search';
import type { CodeConnectionStore, StoredUnlinked } from '../adapters/storage/code-connection';
import type { RecordStore } from '../adapters/storage/records';
import { healthSummary, type HealthSummary } from '../core/code/connection-health';
import { suggestLinks, type LinkCandidate, type Suggestion } from '../core/code/link-inference';
import { shaMatch } from '../core/code/sha';
import type { IsoTime, IssueRecord } from '../core/types';
import { loadRecords } from './get-release-readiness';

export const MAX_CANDIDATES = 50;
const MAX_CANDIDATE_FILES = 200;

export interface CodeConnectionDeps {
  /** Must act as the viewing user (asUser). */
  search: JiraSearchPort;
  records: Pick<RecordStore, 'load'>;
  codeConnection: CodeConnectionStore;
  /** Must act as the viewing user (asUser). */
  permissions: ProjectPermissionsPort;
  /** The code webhook URL (without any token). */
  webhookUrl?: () => Promise<string>;
  now(): IsoTime;
  log?(message: string): void;
}

export interface SuggestedChange {
  repo: string;
  host: 'github' | 'bitbucket';
  sha: string;
  prId?: number;
  /** Commit message or PR title (first line). */
  title: string;
  branch: string;
  at: string;
  url?: string;
  suggestions: Suggestion[];
}

export interface CodeConnectionView {
  health: HealthSummary;
  /** The webhook URL, shown to project admins only. */
  setup: { isAdmin: boolean; url?: string };
  suggestions: SuggestedChange[];
  /** Unlinked commits and PRs ChangeGuard keeps, with or without a suggestion here. */
  unlinkedCount: number;
}

/** Open issues, and issues updated in the last two weeks: where unlinked work most likely belongs. */
export const candidatesJql = (projectKey: string) =>
  `project = ${jqlString(projectKey)} AND (statusCategory != Done OR updated >= -14d) ORDER BY updated DESC`;

/** A search hit and its stored record → what the suggestion signals compare. Pure. */
export function candidateFrom(
  issue: {
    key: string;
    summary: string;
    assigneeAccountId?: string;
    statusCategory?: string;
  },
  record?: IssueRecord,
): LinkCandidate {
  const files = new Set<string>();
  for (const e of record?.code.events ?? []) for (const f of e.files ?? []) files.add(f);
  for (const p of record?.code.prs ?? []) for (const f of p.files ?? []) files.add(f);
  const start = (record?.evidence ?? [])
    .filter((e) => e.kind === 'dev-start')
    .sort((a, b) => a.at.localeCompare(b.at))[0];
  return {
    key: issue.key,
    summary: issue.summary,
    ...(issue.assigneeAccountId ? { assigneeAccountId: issue.assigneeAccountId } : {}),
    ...(start ? { startedBy: start.by, inProgressSince: start.at } : {}),
    inProgress: issue.statusCategory === 'indeterminate',
    files: [...files].slice(0, MAX_CANDIDATE_FILES),
  };
}

export async function getCodeConnection(
  deps: CodeConnectionDeps,
  projectKey: string,
): Promise<CodeConnectionView> {
  const [repos, unlinked, decisions, isAdmin] = await Promise.all([
    deps.codeConnection.repos(),
    deps.codeConnection.unlinked(),
    deps.codeConnection.decisions(projectKey),
    deps.permissions.canAdministerProject(projectKey).catch(() => false),
  ]);

  let url: string | undefined;
  if (isAdmin && deps.webhookUrl) {
    try {
      url = await deps.webhookUrl();
    } catch (err) {
      deps.log?.(`ChangeGuard project page: web trigger URL not available (${String(err)})`);
    }
  }

  // Changes already confirmed for this project are not suggested again.
  const open = unlinked.filter(
    (u) => !decisions.confirmed.some((c) => c.repo === u.repo && shaMatch(c.sha, u.sha)),
  );
  let suggestions: SuggestedChange[] = [];
  if (open.length) {
    const found = await deps.search.search(candidatesJql(projectKey), MAX_CANDIDATES);
    const hits = await loadRecords(deps.records, projectKey, found.issues, deps.log);
    const candidates = hits.map((h) => candidateFrom(h.issue, h.record));
    suggestions = suggestLinks<StoredUnlinked>(
      open,
      candidates,
      projectKey,
      new Set(decisions.rejected),
    ).map(({ change, suggestions }) => ({
      repo: change.repo,
      host: change.host,
      sha: change.sha,
      ...(change.prId !== undefined ? { prId: change.prId } : {}),
      title: change.message,
      branch: change.branch,
      at: change.at,
      ...(change.url ? { url: change.url } : {}),
      suggestions,
    }));
  }

  return {
    health: healthSummary(repos, deps.now()),
    setup: { isAdmin, ...(url ? { url } : {}) },
    suggestions,
    unlinkedCount: open.length,
  };
}
