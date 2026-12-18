/**
 * Teamwork Graph cross-check (T-0408) and deployments for R17 (T-1206). When the panel opens or
 * a Rovo action reads an issue (as the user), ask the graph for the commits and deployments
 * linked to it, add commits no webhook delivered, store the deployments (state and time only)
 * and re-assess when either changed. Asked at most once per GRAPH_RECHECK_MS per issue.
 * Idempotent: known commits are skipped and nothing is re-assessed when nothing changed.
 * Fails closed: any graph error is logged and the record is returned unchanged.
 */
import type { IssueData } from '../adapters/jira/issues';
import {
  workItemAri,
  type GraphCommit,
  type GraphDeployment,
} from '../adapters/teamwork-graph/client';
import { capDeployments } from '../adapters/storage/graph-checks';
import type { DeploymentFact } from '../core/code/deploy-drift';
import { missedCommits } from '../core/code/graph-commits';
import { plural } from '../core/risk/text';
import type { IssueRecord } from '../core/types';
import type { TrackingDeps } from './deps';
import { refreshIssue } from './refresh-issue';

export const GRAPH_RECHECK_MS = 2 * 60 * 1000;

const why = (err: unknown) => (err instanceof Error ? err.message : String(err));

export async function crossCheckWithGraph(
  deps: TrackingDeps,
  record: IssueRecord,
  issue: IssueData,
): Promise<IssueRecord> {
  const { graph, graphChecks } = deps;
  if (!graph || !graphChecks) return record;
  try {
    const now = deps.now();
    const previous = await graphChecks.get(issue.id);
    if (previous && Date.parse(now) - Date.parse(previous.checkedAt) < GRAPH_RECHECK_MS)
      return record;
    const ari = workItemAri(graph.cloudId, issue.id);

    let commits: GraphCommit[] = [];
    try {
      // The graph can reveal repository details that another issue viewer cannot access.
      // Retain only the hash and timestamp needed to compare a recorded code baseline.
      commits = (await graph.port.developmentArtifacts(ari)).commits.map(({ sha, at }) => ({
        sha,
        ...(at ? { at } : {}),
      }));
    } catch (err) {
      deps.log?.(`ChangeGuard ${issue.key}: Teamwork Graph commits not read (${why(err)})`);
    }
    let deployments: DeploymentFact[] = previous?.deployments ?? [];
    try {
      deployments = capDeployments(
        (await graph.port.deployments(ari)).map((d: GraphDeployment) => ({
          ...(d.state ? { state: d.state } : {}),
          ...(d.at ? { at: d.at } : {}),
          ...(d.commits ? { commits: d.commits } : {}),
        })),
      );
    } catch (err) {
      deps.log?.(`ChangeGuard ${issue.key}: Teamwork Graph deployments not read (${why(err)})`);
    }
    await graphChecks.set(issue.id, { checkedAt: now, deployments });

    const project = await deps.config.getProject(issue.projectKey);
    const added = missedCommits(record.code.events, commits, project);
    const deploysChanged =
      JSON.stringify(deployments) !== JSON.stringify(previous?.deployments ?? []);
    if (added.length === 0 && !deploysChanged) return record;

    const events = [...record.code.events, ...added].sort(
      (a, b) => Date.parse(a.at) - Date.parse(b.at),
    );
    const next: IssueRecord = added.length
      ? { ...record, code: { ...record.code, events, lastSyncedAt: now } }
      : record;
    const audit = added.length
      ? [
          {
            at: now,
            type: 'code' as const,
            detail: `${plural(added.length, 'commit')} found through Teamwork Graph that no webhook delivered (${added.map((e) => e.sha.slice(0, 7)).join(', ')})`,
          },
        ]
      : [];
    return await refreshIssue(deps, next, issue, project, audit);
  } catch (err) {
    deps.log?.(`ChangeGuard ${issue.key}: Teamwork Graph cross-check skipped (${why(err)})`);
    return record;
  }
}
