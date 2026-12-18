import { describe, expect, it } from 'vitest';
import {
  createTeamworkGraph,
  GraphUnavailable,
  jiraSpaceAri,
  workItemAri,
  type GraphRequester,
} from './client';

type Call = { query: string; variables: Record<string, unknown>; operationName: string };

function fakeRequester(pages: Array<{ status?: number; body: unknown }>) {
  const calls: Call[] = [];
  const requester: GraphRequester = async (query, variables, operationName) => {
    calls.push({ query, variables, operationName });
    const page = pages.shift() ?? { body: { data: {} } };
    return {
      ok: (page.status ?? 200) < 400,
      status: page.status ?? 200,
      json: async () => page.body,
    };
  };
  return { requester, calls };
}

const conn = (field: string, nodes: unknown[], next?: string) => ({
  data: {
    [field]: {
      edges: nodes.map((node) => ({ node })),
      pageInfo: { hasNextPage: Boolean(next), endCursor: next ?? null },
    },
  },
});

describe('Teamwork Graph adapter', () => {
  it('builds Jira ARIs', () => {
    expect(workItemAri('c-1', '10042')).toBe('ari:cloud:jira:c-1:issue/10042');
    expect(jiraSpaceAri('c-1', '10000')).toBe('ari:cloud:jira:c-1:project/10000');
  });

  it('reads commits and pull requests across pages with a prefixed operation name', async () => {
    const { requester, calls } = fakeRequester([
      {
        body: conn(
          'jiraWorkItemDevelopmentArtifacts',
          [
            {
              __typename: 'ExternalCommit',
              id: 'c1',
              hash: 'ABCDEF1234',
              message: 'PAY-1 x',
              createdAt: '2026-12-16T00:00:00Z',
              url: 'https://x',
            },
            {
              __typename: 'ExternalPullRequest',
              id: 'p1',
              pullRequestId: '41',
              title: 'Limit',
              status: 'MERGED',
            },
            { __typename: 'ExternalBranch', id: 'b1' },
          ],
          'cur1',
        ),
      },
      {
        body: conn('jiraWorkItemDevelopmentArtifacts', [
          { __typename: 'ExternalCommit', id: 'c2', hash: 'ffff000011' },
        ]),
      },
    ]);
    const art = await createTeamworkGraph(requester).developmentArtifacts('ari:x');
    expect(art.commits).toEqual([
      { sha: 'abcdef1234', message: 'PAY-1 x', at: '2026-12-16T00:00:00Z', url: 'https://x' },
      { sha: 'ffff000011' },
    ]);
    expect(art.pullRequests).toEqual([{ id: '41', title: 'Limit', status: 'MERGED' }]);
    expect(calls).toHaveLength(2);
    expect(calls[0]!.operationName).toMatch(/^changeguard_[A-Za-z]{4,}$/);
    expect(calls[0]!.query).toContain(`query ${calls[0]!.operationName}(`);
    expect(calls[1]!.variables).toMatchObject({ id: 'ari:x', after: 'cur1', first: 25 });
  });

  it('reads deployments with their state, time and environment', async () => {
    const { requester } = fakeRequester([
      {
        body: conn('jiraWorkItemDevelopmentArtifacts', [
          {
            __typename: 'ExternalDeployment',
            id: 'd1',
            displayName: 'Build 2.4.1',
            state: 'SUCCESSFUL',
            lastUpdatedAt: '2026-12-16T10:00:00Z',
            environment: { displayName: 'Production' },
          },
          { __typename: 'ExternalCommit', id: 'c1' },
        ]),
      },
    ]);
    expect(await createTeamworkGraph(requester).deployments('ari:x')).toEqual([
      {
        id: 'd1',
        name: 'Build 2.4.1',
        state: 'SUCCESSFUL',
        at: '2026-12-16T10:00:00Z',
        environment: 'Production',
      },
    ]);
  });

  it('reads exact deployment membership using a registered query and ignores unrelated columns', async () => {
    const { requester, calls } = fakeRequester([
      {
        body: conn('jiraWorkItemDevelopmentArtifacts', [
          { __typename: 'ExternalDeployment', id: 'd1', state: 'SUCCESSFUL' },
        ]),
      },
      {
        body: conn('customQuery', [
          {
            columns: [
              {
                key: 'commit',
                value: { data: { __typename: 'ExternalCommit', hash: 'ABCDEF1234' } },
              },
            ],
          },
          {
            columns: [
              {
                key: 'other',
                value: { data: { __typename: 'ExternalCommit', hash: 'BADBAD1234' } },
              },
            ],
          },
        ]),
      },
    ]);
    expect(await createTeamworkGraph(requester, 'registered-key').deployments('ari:x')).toEqual([
      { id: 'd1', state: 'SUCCESSFUL', commits: ['abcdef1234'] },
    ]);
    expect(calls[1]?.variables).toMatchObject({
      queryKey: 'registered-key',
      queryParams: { id: 'd1' },
    });
  });

  it('reads teams linked to a Jira space', async () => {
    const { requester, calls } = fakeRequester([
      {
        body: conn('atlassianTeamsBySpace', [
          { id: 't1', displayName: 'Checkout', profileUrl: 'https://t' },
          { id: 't2' },
        ]),
      },
    ]);
    expect(await createTeamworkGraph(requester).teamsForSpace('ari:p')).toEqual([
      { id: 't1', name: 'Checkout', url: 'https://t' },
    ]);
    expect(calls[0]!.variables).toMatchObject({ spaceAri: 'ari:p' });
  });

  it('stops after the page cap even when the graph says there is more', async () => {
    const pages = Array.from({ length: 10 }, (_, i) => ({
      body: conn('jiraWorkItemDevelopmentArtifacts', [], `c${i}`),
    }));
    const { requester, calls } = fakeRequester(pages);
    await createTeamworkGraph(requester).developmentArtifacts('ari:x');
    expect(calls.length).toBe(4);
  });

  it('treats errors inside a 200, HTTP errors and missing data as unavailable', async () => {
    const cases = [
      {
        body: {
          errors: [
            {
              message: 'operation name of the shape',
              extensions: { classification: 'DataFetchingException' },
            },
          ],
        },
      },
      { status: 403, body: {} },
      { body: { data: null } },
    ];
    for (const c of cases) {
      const { requester } = fakeRequester([c]);
      await expect(createTeamworkGraph(requester).deployments('ari:x')).rejects.toBeInstanceOf(
        GraphUnavailable,
      );
    }
  });
});
