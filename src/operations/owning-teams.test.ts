import { describe, expect, it } from 'vitest';
import { pay102Assessed } from '../../test/fixtures/records';
import { jiraSpaceAri } from '../adapters/teamwork-graph/client';
import { FakeTeamworkGraph } from '../adapters/teamwork-graph/fake';
import { owningTeams } from './owning-teams';

const projects = { projectId: async (key: string) => (key === 'PAY' ? '10000' : undefined) };

describe('owningTeams (T-1501)', () => {
  it('names the teams that own the issue and its linked items', async () => {
    const graph = new FakeTeamworkGraph();
    graph.teams.set(jiraSpaceAri('c', '10000'), [{ id: 't1', name: 'Checkout' }]);
    const teams = await owningTeams(
      { graph: { port: graph, cloudId: 'c' }, projects },
      pay102Assessed(),
    );
    expect(teams).toHaveLength(1);
    expect(teams[0]).toMatchObject({ id: 't1', name: 'Checkout' });
    expect(teams[0]!.items[0]).toBe('PAY-102');
  });

  it('returns nothing without the graph, without project access, or when the graph fails', async () => {
    const graph = new FakeTeamworkGraph();
    expect(await owningTeams({ projects }, pay102Assessed())).toEqual([]);
    expect(
      await owningTeams(
        { graph: { port: graph, cloudId: 'c' }, projects: { projectId: async () => undefined } },
        pay102Assessed(),
      ),
    ).toEqual([]);
    graph.fail = true;
    const log: string[] = [];
    expect(
      await owningTeams(
        { graph: { port: graph, cloudId: 'c' }, projects, log: (m) => log.push(m) },
        pay102Assessed(),
      ),
    ).toEqual([]);
    expect(log).toHaveLength(1);
  });

  it('keeps teams from accessible projects when another project lookup fails', async () => {
    const graph = new FakeTeamworkGraph();
    graph.teams.set(jiraSpaceAri('c', '10000'), [{ id: 't1', name: 'Checkout' }]);
    const record = pay102Assessed();
    record.assessment!.impact.push({ kind: 'dependent', key: 'OTHER-4', action: 'Review' });
    const failingProjects = {
      projectId: async (key: string) => {
        if (key === 'OTHER') throw new Error('not available');
        return '10000';
      },
    };
    expect(
      await owningTeams(
        { graph: { port: graph, cloudId: 'c' }, projects: failingProjects },
        record,
      ),
    ).toMatchObject([{ id: 't1', name: 'Checkout' }]);
  });
});
