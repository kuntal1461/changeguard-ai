/** In-memory TeamworkGraphPort for operation tests. `fail` makes every call unavailable. */
import {
  GraphUnavailable,
  type DevelopmentArtifacts,
  type GraphDeployment,
  type GraphTeam,
  type TeamworkGraphPort,
} from './client';

export class FakeTeamworkGraph implements TeamworkGraphPort {
  readonly artifacts = new Map<string, DevelopmentArtifacts>();
  readonly deploys = new Map<string, GraphDeployment[]>();
  readonly teams = new Map<string, GraphTeam[]>();
  fail = false;
  calls = 0;

  private check() {
    this.calls++;
    if (this.fail) throw new GraphUnavailable('fake');
  }
  async developmentArtifacts(ari: string): Promise<DevelopmentArtifacts> {
    this.check();
    return structuredClone(this.artifacts.get(ari) ?? { commits: [], pullRequests: [] });
  }
  async deployments(ari: string): Promise<GraphDeployment[]> {
    this.check();
    return structuredClone(this.deploys.get(ari) ?? []);
  }
  async teamsForSpace(ari: string): Promise<GraphTeam[]> {
    this.check();
    return structuredClone(this.teams.get(ari) ?? []);
  }
}
