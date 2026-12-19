import { beforeEach, describe, expect, it } from 'vitest';
import { FakeJira } from '../adapters/jira/fake';
import type { IssueData } from '../adapters/jira/issues';
import type { Delivery } from '../adapters/code-hosts/webhook-payloads';
import { createCodeConnectionStore } from '../adapters/storage/code-connection';
import { createConfigStore } from '../adapters/storage/config';
import { createDeliveryLog } from '../adapters/storage/deliveries';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore } from '../adapters/storage/records';
import { DEFAULT_PROJECT_CONFIG } from '../shared/config/defaults';
import { recordCodeDelivery, type CodeDeps } from './record-code-event';
import { recordRequirementChange } from './record-requirement-change';

const issue = (status: string): IssueData => ({
  id: '10118',
  key: 'PAY-118',
  projectKey: 'PAY',
  status,
  issueType: 'Story',
  tracked: { summary: 'Round limit checks to two decimals', description: 'Round to two decimals.' },
  fixVersions: [{ name: '2.4', released: false }],
  links: [
    { key: 'PAY-119', issueType: 'Test', relation: 'is tested by' },
    { key: 'PAY-120', issueType: 'Test', relation: 'is tested by' },
  ],
  subtasks: [],
});

const HEAD_APPROVED = 'd4e5f6a7b8c9d0e1f2a3b4c5d6e7f8091a2b3c4d';
const REFACTOR = '7a8b9cd0e1f2a3b4c5d6e7f8091a2b3c4d5e6f70';

const prDelivery = (
  action: 'opened' | 'merged',
  headSha: string,
  id = 'pr-' + action + headSha,
): Delivery => ({
  kind: 'pr',
  host: 'bitbucket',
  deliveryId: id,
  repo: 'changeguard-demo/payment-service',
  action,
  pr: {
    id: 57,
    title: 'PAY-118 Round limit checks',
    state: action === 'merged' ? 'MERGED' : 'OPEN',
    headSha,
    branch: 'PAY-118-rounding',
    at: '2026-12-14T10:00:00Z',
  },
});
const push = (
  branch: string,
  commits: Array<{
    sha: string;
    message: string;
    files?: string[];
    at?: string;
    mergeOfPr?: number;
  }>,
  id = 'push-' + commits[0]!.sha,
): Delivery => ({
  kind: 'push',
  host: 'github',
  deliveryId: id,
  repo: 'changeguard-demo/payment-service',
  changes: [
    {
      branch,
      createdBranch: false,
      truncated: false,
      commits: commits.map((c) => ({ at: '2026-12-15T09:20:00Z', ...c })),
    },
  ],
});

let kv: MemoryStore;
let jira: FakeJira;
let deps: CodeDeps;
let clock = '2026-12-13T10:00:00Z';

beforeEach(async () => {
  kv = new MemoryStore();
  jira = new FakeJira();
  let n = 0;
  clock = '2026-12-13T10:00:00Z';
  deps = {
    jira,
    records: createRecordStore(kv),
    config: createConfigStore(kv),
    deliveries: createDeliveryLog(kv),
    now: () => clock,
    newId: () => `ev-${++n}`,
  };
  await deps.config.setProject('PAY', {
    ...DEFAULT_PROJECT_CONFIG,
    highRiskPaths: ['src/payment/**'],
  });
  jira.put(issue('In Progress'));
  await recordRequirementChange(deps, { issueId: '10118', actor: 'po' }); // PAY becomes a known project
  // PR #57 opened with the head QA will test, then QA approves
  clock = '2026-12-14T10:05:00Z';
  await recordCodeDelivery(deps, prDelivery('opened', HEAD_APPROVED.slice(0, 12)));
  clock = '2026-12-14T11:00:00Z';
  jira.put(issue('QA Approved'));
  const changelog = { items: [{ field: 'status', fromString: 'In QA', toString: 'QA Approved' }] };
  jira.addHistory('10118', { created: clock, author: 'qa', ...changelog });
  await recordRequirementChange(deps, { issueId: '10118', actor: 'qa', changelog });
  clock = '2026-12-15T10:00:00Z';
});

const load = async () => (await deps.records.load('PAY', '10118'))!;

describe('recordCodeDelivery', () => {
  it('records the PR and a PR sign-off when it opens; QA evidence holds the PR head', async () => {
    const r = await load();
    expect(r.code.prs).toEqual([
      expect.objectContaining({ id: 57, state: 'OPEN', headSha: HEAD_APPROVED.slice(0, 12) }),
    ]);
    expect(r.evidence.map((e) => [e.kind, e.source])).toEqual([
      ['pr', 'pr:57:opened'],
      ['qa', 'status:QA Approved'],
    ]);
    expect(r.evidence[1]!.codeBaseline.prs).toEqual([
      { id: 57, headSha: HEAD_APPROVED.slice(0, 12) },
    ]);
  });

  it('the push that creates a branch links only commits that name the issue', async () => {
    const created = push('PAY-118-rounding', [
      {
        sha: 'f'.repeat(40),
        message: 'PAY-118 Round limits',
        files: ['src/payment/Rounding.java'],
      },
      { sha: 'e'.repeat(40), message: 'Add source files', files: ['src/payment/Other.java'] },
    ]);
    if (created.kind === 'push') created.changes[0]!.createdBranch = true;
    await recordCodeDelivery(deps, created);
    const shas = (await load()).code.events.map((e) => e.sha);
    expect(shas).toContain('f'.repeat(40));
    expect(shas).not.toContain('e'.repeat(40));
  });

  it('a push to the PAY-118 branch is a material, high-risk code event and makes QA stale (worked example B)', async () => {
    const out = await recordCodeDelivery(
      deps,
      push('PAY-118-rounding', [
        {
          sha: REFACTOR,
          message: 'Refactor limit rounding',
          files: ['src/payment/Rounding.java', 'src/payment/LimitValidator.java'],
        },
      ]),
    );
    expect(out).toEqual({ status: 'recorded', issues: ['PAY-118'] });
    const r = await load();
    expect(r.code.events.at(-1)).toMatchObject({
      type: 'push',
      sha: REFACTOR,
      class: 'material',
      highRisk: true,
      branch: 'PAY-118-rounding',
    });
    expect(r.evidence.find((e) => e.kind === 'qa')).toMatchObject({
      state: 'stale',
      staleCause: 'code',
      staleSince: { sha: REFACTOR },
    });
    expect(r.assessment!.rules.map((x) => x.id)).toEqual(['R1', 'R13', 'R14', 'R7', 'R8', 'R9']);
    expect(jira.properties.get('10118')).toMatchObject({
      stale: 'true',
      drift: ['code'],
      qaCodeStale: 'true',
    });
  });

  it('fetches file lists for Bitbucket commits that link to an issue (no files in the payload)', async () => {
    const asked: string[] = [];
    const delivery = push('PAY-118-rounding', [
      { sha: REFACTOR, message: 'Refactor limit rounding' },
    ]);
    if (delivery.kind === 'push') (delivery as { host: string }).host = 'bitbucket';
    await recordCodeDelivery(
      {
        ...deps,
        commitFiles: {
          filesFor: async (repo, sha) => {
            asked.push(`${repo}@${sha}`);
            return ['src/payment/Rounding.java', 'src/payment/LimitValidator.java'];
          },
        },
      },
      delivery,
    );
    expect(asked).toEqual([`changeguard-demo/payment-service@${REFACTOR}`]);
    expect((await load()).code.events.at(-1)).toMatchObject({
      sha: REFACTOR,
      files: ['src/payment/Rounding.java', 'src/payment/LimitValidator.java'],
      class: 'material',
      highRisk: true,
    });
  });

  it('keeps files unknown (material) when the file lookup fails', async () => {
    const delivery = push('PAY-118-rounding', [
      { sha: REFACTOR, message: 'Refactor limit rounding' },
    ]);
    (delivery as { host: string }).host = 'bitbucket';
    await recordCodeDelivery(
      { ...deps, commitFiles: { filesFor: async () => Promise.reject(new Error('403')) } },
      delivery,
    );
    const event = (await load()).code.events.at(-1)!;
    expect(event.files).toBeUndefined();
    expect(event.class).toBe('material');
  });

  it('ignores a repeated delivery', async () => {
    const d = push(
      'PAY-118-rounding',
      [{ sha: REFACTOR, message: 'x', files: ['src/payment/A.java'] }],
      'same-id',
    );
    await recordCodeDelivery(deps, d);
    expect(await recordCodeDelivery(deps, d)).toEqual({ status: 'duplicate', issues: [] });
  });

  it('keeps QA valid after a test-only commit', async () => {
    await recordCodeDelivery(
      deps,
      push('PAY-118-rounding', [
        {
          sha: '9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d',
          message: 'PAY-118 add tests',
          files: ['src/test/java/RoundingTest.java'],
        },
      ]),
    );
    const r = await load();
    expect(r.code.events.at(-1)).toMatchObject({ class: 'minor' });
    expect(r.evidence.find((e) => e.kind === 'qa')!.state).toBe('valid');
  });

  it('a merge of the approved head (short Bitbucket hash vs full) is not drift, and the merge commit on main is skipped', async () => {
    await recordCodeDelivery(deps, prDelivery('merged', HEAD_APPROVED.slice(0, 12)));
    await recordCodeDelivery(
      deps,
      push('main', [
        {
          sha: 'eeee'.repeat(10),
          message: 'Merge pull request #57 from org/PAY-118-rounding',
          mergeOfPr: 57,
          files: ['src/payment/Rounding.java'],
        },
      ]),
    );
    const r = await load();
    expect(r.code.prs[0]!.state).toBe('MERGED');
    expect(r.code.events.some((e) => e.sha === 'eeee'.repeat(10))).toBe(false);
    expect(r.evidence.find((e) => e.kind === 'qa')!.state).toBe('valid');
    expect(r.evidence.filter((e) => e.kind === 'pr').map((e) => [e.source, e.state])).toEqual([
      ['pr:57:opened', 'superseded'],
      ['pr:57:merged', 'valid'],
    ]);
  });

  it('links a commit on another branch only by the key in its message, and skips unknown projects', async () => {
    const out = await recordCodeDelivery(
      deps,
      push('main', [
        { sha: 'a'.repeat(40), message: 'OPS-12 unrelated', files: ['x.ts'] },
        { sha: 'b'.repeat(40), message: 'Fix UTF-8 handling', files: ['y.ts'] },
      ]),
    );
    expect(out.issues).toEqual([]);
  });

  it('ignores pings', async () => {
    expect(await recordCodeDelivery(deps, { kind: 'ping', host: 'github' })).toEqual({
      status: 'ignored',
      issues: [],
    });
  });
});

describe('code connection bookkeeping (T-1301 to T-1303)', () => {
  const withStore = () => ({ ...deps, codeConnection: createCodeConnectionStore(kv) });

  it('records repository health, keeps unlinked commits for suggestions and learns code areas', async () => {
    jira.put({
      ...issue('QA Approved'),
      tracked: { ...issue('x').tracked, components: [{ name: 'Payments' }] },
    });
    const d = withStore();
    await recordCodeDelivery(
      d,
      push('PAY-118-rounding', [
        { sha: REFACTOR, message: 'Refactor limit rounding', files: ['src/payment/Rounding.java'] },
      ]),
    );
    await recordCodeDelivery(
      d,
      push('feature/118-cleanup', [
        {
          sha: 'c'.repeat(40),
          message: 'Tidy rounding helper',
          files: ['src/payment/Rounding.java'],
        },
        { sha: 'd'.repeat(40), message: 'Merge pull request #9 from x', mergeOfPr: 9 },
      ]),
    );
    const repos = await d.codeConnection.repos();
    expect(repos).toHaveLength(1);
    expect(repos[0]).toMatchObject({ repo: 'changeguard-demo/payment-service', deliveries: 2 });
    expect(repos[0]!.recent.map((c) => [c.sha.slice(0, 4), c.linked])).toEqual([
      ['7a8b', true],
      ['cccc', false],
    ]);
    const unlinked = await d.codeConnection.unlinked();
    expect(unlinked).toEqual([
      expect.objectContaining({
        sha: 'c'.repeat(40),
        branch: 'feature/118-cleanup',
        files: ['src/payment/Rounding.java'],
        url: `https://github.com/changeguard-demo/payment-service/commit/${'c'.repeat(40)}`,
      }),
    ]);
    expect(await d.codeConnection.areas('PAY')).toEqual({
      Payments: { 'payment-service/src/payment/': 1 },
    });
  });

  it('keeps a PR without an issue key as an unlinked suggestion source', async () => {
    const d = withStore();
    await recordCodeDelivery(d, {
      kind: 'pr',
      host: 'bitbucket',
      deliveryId: 'pr-x',
      repo: 'changeguard-demo/payment-service',
      action: 'opened',
      pr: {
        id: 60,
        title: 'Round limit checks again',
        state: 'OPEN',
        headSha: 'f'.repeat(12),
        branch: 'feature/rounding',
        at: '2026-12-15T10:00:00Z',
        description: 'Follow-up for pay-118',
      },
    });
    expect(await d.codeConnection.unlinked()).toEqual([
      expect.objectContaining({
        sha: 'f'.repeat(12),
        prId: 60,
        prDescription: 'Follow-up for pay-118',
        url: 'https://bitbucket.org/changeguard-demo/payment-service/pull-requests/60',
        pr: { id: 60, title: 'Round limit checks again', state: 'OPEN', action: 'opened' },
      }),
    ]);
  });

  it('fetches Bitbucket files for unlinked commits too, after the linked ones', async () => {
    const asked: string[] = [];
    const delivery = push('main', [{ sha: 'e'.repeat(40), message: 'No key here' }]);
    if (delivery.kind === 'push') (delivery as { host: string }).host = 'bitbucket';
    const d = {
      ...withStore(),
      commitFiles: {
        filesFor: async (_repo: string, sha: string) => {
          asked.push(sha);
          return ['src/a.ts'];
        },
      },
    };
    await recordCodeDelivery(d, delivery);
    expect(asked).toEqual(['e'.repeat(40)]);
    expect((await d.codeConnection.unlinked())[0]!.files).toEqual(['src/a.ts']);
  });
});
