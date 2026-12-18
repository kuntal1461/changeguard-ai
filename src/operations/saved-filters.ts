/**
 * Ready-made filters (FR-49, T-0904): "Stale approvals" and "Code changed after QA" for a
 * project, as JQL over the indexed `changeguard` issue property. The panel shows the JQL (to
 * paste as a board quick filter) and, after the user confirms, saves it as a Jira filter owned by
 * the user (asUser). Saving twice returns the filter saved the first time.
 */
import type { JiraFiltersPort, SavedFilter } from '../adapters/jira/filters';
import type { JiraIssuesPort } from '../adapters/jira/issues';
import { copy } from '../shared/copy';

export const FILTER_IDS = ['stale-approvals', 'code-after-qa'] as const;
export type FilterId = (typeof FILTER_IDS)[number];

export const isFilterId = (x: unknown): x is FilterId =>
  typeof x === 'string' && (FILTER_IDS as readonly string[]).includes(x);

export interface ReadyMadeFilter {
  id: FilterId;
  name: string;
  jql: string;
  description: string;
}

const PROJECT_KEY = /^[A-Z][A-Z0-9_]{0,254}$/;

/** The two filters for a project. Pure. Throws on a key that is not a Jira project key. */
export function readyMadeFilters(projectKey: string): ReadyMadeFilter[] {
  if (!PROJECT_KEY.test(projectKey)) throw new Error(`Not a project key: ${projectKey}`);
  return [
    {
      id: 'stale-approvals',
      name: copy.filters.staleName(projectKey),
      jql: `project = ${projectKey} AND changeguardStale = "true" ORDER BY changeguardRisk DESC`,
      description: copy.filters.staleDescription,
    },
    {
      id: 'code-after-qa',
      name: copy.filters.codeName(projectKey),
      jql: `project = ${projectKey} AND changeguardQaCodeStale = "true" ORDER BY changeguardRisk DESC`,
      description: copy.filters.codeDescription,
    },
  ];
}

export interface FilterDeps {
  /** Must act as the user (asUser): the issue read checks they can see the project. */
  jira: Pick<JiraIssuesPort, 'getIssue'>;
  /** Must act as the user (asUser): the filter is theirs. */
  filters: JiraFiltersPort;
  log?(message: string): void;
}

export type FilterOutcome = 'created' | 'updated' | 'exists';

export async function createSavedFilter(
  deps: FilterDeps,
  input: { issueId: string; filter: FilterId; confirm: true },
): Promise<{ outcome: FilterOutcome; filter: SavedFilter }> {
  if (input.confirm !== true) throw new Error('A filter is saved only after confirmation.');
  if (!isFilterId(input.filter)) throw new Error(`Unknown filter: ${String(input.filter)}`);
  const issue = await deps.jira.getIssue(input.issueId);
  const def = readyMadeFilters(issue.projectKey).find((f) => f.id === input.filter)!;
  const mine = await deps.filters.myFilters();
  const same = mine.find((f) => f.name === def.name);
  const legacyCodeJql = `project = ${issue.projectKey} AND changeguardDrift = "code" ORDER BY changeguardRisk DESC`;
  if (same && def.id === 'code-after-qa' && same.jql === legacyCodeJql) {
    const filter = await deps.filters.updateFilter(same.id, {
      name: def.name,
      jql: def.jql,
      description: def.description,
    });
    return { outcome: 'updated', filter };
  }
  if (same) return { outcome: 'exists', filter: same };
  const filter = await deps.filters.createFilter({
    name: def.name,
    jql: def.jql,
    description: def.description,
  });
  deps.log?.(`ChangeGuard: saved filter "${def.name}" (${filter.id})`);
  return { outcome: 'created', filter };
}
