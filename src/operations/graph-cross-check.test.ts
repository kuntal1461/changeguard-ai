import { beforeEach, describe, expect, it } from 'vitest';
import { pay118Current } from '../../test/fixtures/records';
import { FakeJira } from '../adapters/jira/fake';
import type { IssueData } from '../adapters/jira/issues';
import { createConfigStore } from '../adapters/storage/config';
import { createGraphCheckStore, type GraphCheckStore } from '../adapters/storage/graph-checks';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore, type RecordStore } from '../adapters/storage/records';
import { workItemAri } from '../adapters/teamwork-graph/client';
import { FakeTeamworkGraph } from '../adapters/teamwork-graph/fake';
import { normaliseFields } from '../core/requirement/normalise';
import { snapshot } from '../core/requirement/snapshot';
import { AC_MATCH_SIMILARITY } from '../shared/config/defaults';
import type { TrackingDeps } from './deps';
import { currentRecord } from './open-issue';

const ISSUE: IssueData = {
  id: '10118',
  key: 'PAY-118',
  projectKey: 'PAY',
  projectId: '10000',
  status: 'QA Approved',
  issueType: 'Story',
  tracked: { summary: 'Rounding', description: 'Round limit checks to two decimals.' },
  fixVersions: [{ name: '2.4', released: false }],
  links: [],
  subtasks: [],
};
const ARI = workItemAri('cloud-1', '10118');

let jira: FakeJira;
let records: RecordStore;
let graphChecks: GraphCheckStore;
let graph: FakeTeamworkGraph;
let now: string;
let log: string[];

const deps = (withGraph = true): TrackingDeps => ({
  jira,
  records,
  config: createConfigStore(kv),
  now: () => now,
  newId: () => 'id',
  log: (m) => log.push(m),
  graphChecks,
  ...(withGraph ? { graph: { port: graph, cloudId: 'cloud-1' } } : {}),
});
let kv: MemoryStore;

beforeEach(async () => {
  kv = new MemoryStore();
  jira = new FakeJira();
  jira.put(ISSUE);
  records = createRecordStore(kv);
  graphChecks = createGraphCheckStore(kv);
  graph = new FakeTeamworkGraph();
  now = '2026-12-16T10:00:00Z';
  log = [];
  const r = pay118Current();
  r.versions[r.versions.length - 1]!.hash = snapshot(
    normaliseFields(ISSUE.tracked),
    undefined,
    AC_MATCH_SIMILARITY,
  ).hash;
  await records.save(r);
});

const missed = { sha: '7a8b9c0d1e2f3a4b', at: '2026-12-15T09:20:00Z', message: 'PAY-118 refactor' };

describe('Teamwork Graph cross-check (T-0408)', () => {
  it('adds a commit no webhook delivered and makes the QA sign-off stale', async () => {
    graph.artifacts.set(ARI, { commits: [missed], pullRequests: [] });
    const r = await currentRecord(deps(), '10118');
    expect(r.code.events.map((e) => e.sha)).toEqual(['7a8b9c0d1e2f3a4b']);
    expect(r.code.events[0]).toMatchObject({ class: 'material', type: 'push' });
    expect(r.code.events[0]?.message).toBeUndefined();
    expect(r.evidence.find((e) => e.kind === 'qa')?.state).toBe('stale');
    expect(r.audit.some((a) => a.detail.includes('Teamwork Graph'))).toBe(true);
    expect(r.assessment?.rules.map((x) => x.id)).toContain('R13');
  });

  it('asks the graph at most once every few minutes and never adds a commit twice', async () => {
    graph.artifacts.set(ARI, { commits: [missed], pullRequests: [] });
    await currentRecord(deps(), '10118');
    const calls = graph.calls;
    await currentRecord(deps(), '10118');
    expect(graph.calls).toBe(calls);
    now = '2026-12-16T10:10:00Z';
    const r = await currentRecord(deps(), '10118');
    expect(graph.calls).toBeGreaterThan(calls);
    expect(r.code.events).toHaveLength(1);
    expect(r.audit.filter((a) => a.detail.includes('Teamwork Graph'))).toHaveLength(1);
  });

  it('flags deployed code QA never approved (R17) from a successful deployment', async () => {
    graph.artifacts.set(ARI, { commits: [missed], pullRequests: [] });
    graph.deploys.set(ARI, [
      {
        id: 'd1',
        name: 'Build 2.4.1',
        state: 'SUCCESSFUL',
        at: '2026-12-15T12:00:00Z',
        environment: 'Production',
      },
    ]);
    const r = await currentRecord(deps(), '10118');
    const r17 = r.assessment?.rules.find((x) => x.id === 'R17');
    expect(r17?.reason).toBe(
      'Deployed code may include 1 commit not covered by the QA sign-off (7a8b9c0)',
    );
    // Stored without names; a later refresh as the app (no graph) keeps R17.
    expect(await graphChecks.get('10118')).toEqual({
      checkedAt: now,
      deployments: [{ state: 'SUCCESSFUL', at: '2026-12-15T12:00:00Z' }],
    });
  });

  it('uses exact deployment membership and saves only the needed facts', async () => {
    graph.artifacts.set(ARI, { commits: [missed], pullRequests: [] });
    graph.deploys.set(ARI, [
      {
        id: 'd1',
        state: 'SUCCESSFUL',
        at: '2026-12-15T12:00:00Z',
        commits: [missed.sha],
      },
    ]);
    const r = await currentRecord(deps(), '10118');
    expect(r.assessment?.rules.find((rule) => rule.id === 'R17')?.reason).toBe(
      'Deployed code includes 1 commit not covered by the QA sign-off (7a8b9c0)',
    );
    expect((await graphChecks.get('10118'))?.deployments).toEqual([
      { state: 'SUCCESSFUL', at: '2026-12-15T12:00:00Z', commits: [missed.sha] },
    ]);
  });

  it('hides itself when the graph is unavailable or not set up: no error, nothing changes', async () => {
    graph.fail = true;
    const before = await records.load('PAY', '10118');
    const r = await currentRecord(deps(), '10118');
    expect(r.code.events).toEqual(before!.code.events);
    expect(r.assessment?.rules.map((x) => x.id)).not.toContain('R17');
    expect(log.some((m) => m.includes('Teamwork Graph'))).toBe(true);

    graph.fail = false;
    graph.artifacts.set(ARI, { commits: [missed], pullRequests: [] });
    const calls = graph.calls;
    await currentRecord(deps(false), '10118');
    expect(graph.calls).toBe(calls);
  });
});
