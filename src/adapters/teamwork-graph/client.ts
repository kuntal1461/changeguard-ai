/**
 * Teamwork Graph API (T-0408, T-1206, T-1501): curated queries, as the user only
 * (`asUser().requestTeamworkGraph`; there is no asApp variant). Read-only.
 *
 * - Errors often arrive inside an HTTP 200 (`errors` array): any error, HTTP failure or missing
 *   `data` throws GraphUnavailable, and callers hide the feature.
 * - A scope the admin did not grant is not an error: the graph silently leaves those rows out,
 *   so "no rows" and "not allowed" look the same. Callers treat empty as "nothing to show".
 * - Operation names must look like `company_operation`; curated queries return at most 25 rows
 *   a page, and a short page can still say hasNextPage, so we page until it is false (capped).
 *
 * Field names follow developer.atlassian.com/platform/teamwork-graph (Dec 2026, Preview/EAP) and
 * are unconfirmed on the live site until P12 is checked.
 */
import { asUser } from '@forge/api';

export interface GraphCommit {
  sha: string;
  at?: string;
  message?: string;
  url?: string;
}
export interface GraphPullRequest {
  id: string;
  title?: string;
  status?: string;
  url?: string;
}
export interface GraphDeployment {
  id: string;
  name?: string;
  state?: string;
  /** When it last changed (finished). */
  at?: string;
  environment?: string;
  /** Exact linked commit hashes when a registered deployment-commit query is available. */
  commits?: string[];
}
export interface GraphTeam {
  id: string;
  name: string;
  url?: string;
}
export interface DevelopmentArtifacts {
  commits: GraphCommit[];
  pullRequests: GraphPullRequest[];
}

export interface TeamworkGraphPort {
  /** Commits and PRs linked to a Jira work item (curated `jiraWorkItemDevelopmentArtifacts`). */
  developmentArtifacts(workItemAri: string): Promise<DevelopmentArtifacts>;
  /** Deployments linked to a Jira work item (curated `jiraWorkItemDevelopmentArtifacts`). */
  deployments(workItemAri: string): Promise<GraphDeployment[]>;
  /** Teams linked to a Jira space (project) (curated `atlassianTeamsBySpace`). */
  teamsForSpace(spaceAri: string): Promise<GraphTeam[]>;
}

export class GraphUnavailable extends Error {
  constructor(detail: string) {
    super(`Teamwork Graph unavailable: ${detail}`);
    this.name = 'GraphUnavailable';
  }
}

export const workItemAri = (cloudId: string, issueId: string) =>
  `ari:cloud:jira:${cloudId}:issue/${issueId}`;
export const jiraSpaceAri = (cloudId: string, projectId: string) =>
  `ari:cloud:jira:${cloudId}:project/${projectId}`;

/** The one call the adapter makes; production wraps asUser().requestTeamworkGraph. */
export type GraphRequester = (
  query: string,
  variables: Record<string, unknown>,
  operationName: string,
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export const forgeGraphRequester: GraphRequester = (query, variables, operationName) =>
  asUser().requestTeamworkGraph(query, variables, operationName);

const PAGE = 25;
const MAX_PAGES = 4;

const ARTIFACTS = `query changeguard_workItemArtifacts($id: ID!, $first: Int, $after: String) {
  jiraWorkItemDevelopmentArtifacts(id: $id, first: $first, after: $after) {
    edges { node { __typename
      ... on ExternalCommit { id hash message createdAt url }
      ... on ExternalPullRequest { id pullRequestId title status url }
    } }
    pageInfo { hasNextPage endCursor }
  }
}`;

const DEPLOYMENTS = `query changeguard_workItemDeployments($id: ID!, $first: Int, $after: String) {
  jiraWorkItemDevelopmentArtifacts(id: $id, first: $first, after: $after) {
    edges { node { __typename
      ... on ExternalDeployment { id displayName state lastUpdatedAt environment { displayName } }
    } }
    pageInfo { hasNextPage endCursor }
  }
}`;

// Register MATCH (deployment:ExternalDeployment {ari: $id})
// -[:external_deployment_has_external_commit]->(commit:ExternalCommit) RETURN commit
// once against this Forge app, then set the returned query key in the Forge environment.
const DEPLOYMENT_COMMITS = `query changeguard_deploymentCommits($queryKey: String!, $queryParams: CypherRequestParams, $first: Int, $after: String) {
  customQuery(queryKey: $queryKey, queryParams: $queryParams, first: $first, after: $after) {
    edges { node { columns { key value { __typename
      ... on CypherQueryResultNode { data { __typename ... on ExternalCommit { hash } } }
    } } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

const TEAMS = `query changeguard_spaceTeams($spaceAri: ID!, $first: Int, $after: String) {
  atlassianTeamsBySpace(spaceAri: $spaceAri, first: $first, after: $after) {
    edges { node { __typename
      ... on AtlassianTeam { id displayName profileUrl }
    } }
    pageInfo { hasNextPage endCursor }
  }
}`;

type Node = Record<string, unknown>;
const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
const opName = (query: string) => /^query (\w+)\(/.exec(query)![1]!;

interface Connection {
  edges?: Array<{ node?: Node | null } | null> | null;
  pageInfo?: { hasNextPage?: boolean; endCursor?: string | null } | null;
}

async function allNodes(
  request: GraphRequester,
  query: string,
  field: string,
  vars: Record<string, unknown>,
): Promise<Node[]> {
  const nodes: Node[] = [];
  let after: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await request(
      query,
      { ...vars, first: PAGE, ...(after ? { after } : {}) },
      opName(query),
    );
    if (!res.ok) throw new GraphUnavailable(`HTTP ${res.status} on ${field}`);
    const body = (await res.json()) as {
      data?: Record<string, Connection | null> | null;
      errors?: Array<{ message?: string; extensions?: { classification?: string } }>;
    };
    if (body?.errors?.length) {
      const e = body.errors[0]!;
      throw new GraphUnavailable(
        `${e.extensions?.classification ?? 'error'} on ${field}: ${String(e.message ?? '').slice(0, 200)}`,
      );
    }
    const conn = body?.data?.[field];
    if (!conn) throw new GraphUnavailable(`no data for ${field}`);
    for (const edge of conn.edges ?? []) if (edge?.node) nodes.push(edge.node);
    after = str(conn.pageInfo?.endCursor);
    if (!conn.pageInfo?.hasNextPage || !after) break;
  }
  return nodes;
}

export function createTeamworkGraph(
  request: GraphRequester = forgeGraphRequester,
  deploymentCommitsQueryKey = process.env['TEAMWORK_GRAPH_DEPLOYMENT_COMMITS_QUERY_KEY'],
): TeamworkGraphPort {
  return {
    async developmentArtifacts(id) {
      const nodes = await allNodes(request, ARTIFACTS, 'jiraWorkItemDevelopmentArtifacts', { id });
      const commits: GraphCommit[] = [];
      const pullRequests: GraphPullRequest[] = [];
      for (const n of nodes) {
        if (n['__typename'] === 'ExternalCommit') {
          const sha = str(n['hash'])?.toLowerCase();
          if (!sha) continue;
          const message = str(n['message']);
          const at = str(n['createdAt']);
          const url = str(n['url']);
          commits.push({
            sha,
            ...(message ? { message } : {}),
            ...(at ? { at } : {}),
            ...(url ? { url } : {}),
          });
        } else if (n['__typename'] === 'ExternalPullRequest') {
          const id = str(n['pullRequestId']) ?? str(n['id']);
          if (!id) continue;
          const title = str(n['title']);
          const status = str(n['status']);
          const url = str(n['url']);
          pullRequests.push({
            id,
            ...(title ? { title } : {}),
            ...(status ? { status } : {}),
            ...(url ? { url } : {}),
          });
        }
      }
      return { commits, pullRequests };
    },
    async deployments(id) {
      const nodes = await allNodes(request, DEPLOYMENTS, 'jiraWorkItemDevelopmentArtifacts', {
        id,
      });
      const deployments = nodes.flatMap((n): GraphDeployment[] => {
        if (n['__typename'] !== 'ExternalDeployment') return [];
        const did = str(n['id']);
        if (!did) return [];
        const name = str(n['displayName']);
        const state = str(n['state']);
        const at = str(n['lastUpdatedAt']);
        const environment = str((n['environment'] as Node | undefined)?.['displayName']);
        return [
          {
            id: did,
            ...(name ? { name } : {}),
            ...(state ? { state } : {}),
            ...(at ? { at } : {}),
            ...(environment ? { environment } : {}),
          },
        ];
      });
      if (!deploymentCommitsQueryKey) return deployments;
      // Bound the additional calls to the deployments the engine can actually retain.
      const latest = deployments
        .sort((a, b) => (Date.parse(b.at ?? '') || 0) - (Date.parse(a.at ?? '') || 0))
        .slice(0, 10);
      return Promise.all(
        latest.map(async (d) => {
          if (d.state?.toUpperCase() !== 'SUCCESSFUL') return d;
          const rows = await allNodes(request, DEPLOYMENT_COMMITS, 'customQuery', {
            queryKey: deploymentCommitsQueryKey,
            queryParams: { id: d.id },
          });
          const commits = rows.flatMap((row) => {
            const columns = row['columns'];
            if (!Array.isArray(columns)) return [];
            return columns.flatMap((column) => {
              const value = column?.value;
              const data = value?.data;
              const hash = str(data?.hash);
              return column?.key === 'commit' && data?.__typename === 'ExternalCommit' && hash
                ? [hash.toLowerCase()]
                : [];
            });
          });
          return { ...d, commits: [...new Set(commits)] };
        }),
      );
    },
    async teamsForSpace(spaceAri) {
      const nodes = await allNodes(request, TEAMS, 'atlassianTeamsBySpace', { spaceAri });
      return nodes.flatMap((n): GraphTeam[] => {
        const id = str(n['id']);
        const name = str(n['displayName']);
        const url = str(n['profileUrl']);
        return id && name ? [{ id, name, ...(url ? { url } : {}) }] : [];
      });
    },
  };
}
