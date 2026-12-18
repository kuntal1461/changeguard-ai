/**
 * Owners and teams (T-1501, FR-32): the teams linked in Teamwork Graph to the projects of the
 * issue, its impact items and its echoes, as the viewing user. Read fresh on every request and
 * never stored, because the graph filters by who is asking. Anything missing (no graph, no
 * project access, a failed call) gives an empty list and the panel shows nothing.
 */
import type { JiraProjectsPort } from '../adapters/jira/projects';
import { jiraSpaceAri, type TeamworkGraphPort } from '../adapters/teamwork-graph/client';
import {
  projectsToAsk,
  teamsToTell,
  type TeamRef,
  type TeamToTell,
} from '../core/impact/owning-teams';
import type { IssueRecord } from '../core/types';

export interface TeamDeps {
  graph?: { port: TeamworkGraphPort; cloudId: string };
  projects?: JiraProjectsPort;
  log?(message: string): void;
}

/** At most this many projects are asked about per request. */
export const MAX_TEAM_PROJECTS = 4;

export async function owningTeams(deps: TeamDeps, record: IssueRecord): Promise<TeamToTell[]> {
  const { graph, projects } = deps;
  if (!graph || !projects) return [];
  const byProject = new Map<string, TeamRef[]>();
  for (const key of projectsToAsk(record.projectKey, record.assessment, MAX_TEAM_PROJECTS)) {
    try {
      const id = await projects.projectId(key);
      if (!id) continue;
      byProject.set(key, await graph.port.teamsForSpace(jiraSpaceAri(graph.cloudId, id)));
    } catch (err) {
      deps.log?.(
        `ChangeGuard ${record.issueKey}: Teamwork Graph teams for ${key} not read (${err instanceof Error ? err.message : String(err)})`,
      );
    }
  }
  return teamsToTell(record.issueKey, record.assessment, byProject);
}
