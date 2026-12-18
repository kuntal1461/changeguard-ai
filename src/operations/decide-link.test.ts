import { beforeEach, describe, expect, it } from 'vitest';
import { FakeJira, FakeJiraSearch } from '../adapters/jira/fake';
import type { IssueData } from '../adapters/jira/issues';
import { FakeProjectPermissions } from '../adapters/jira/permissions';
import { FakeRemoteLinks } from '../adapters/jira/remote-links';
import { JiraError } from '../adapters/jira/client';
import {
  createCodeConnectionStore,
  type CodeConnectionStore,
  type StoredUnlinked,
} from '../adapters/storage/code-connection';
import { createConfigStore } from '../adapters/storage/config';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore } from '../adapters/storage/records';
import { DEFAULT_PROJECT_CONFIG } from '../shared/config/defaults';
import { confirmLink, rejectLink, type LinkDecisionDeps } from './decide-link';
import { getCodeConnection, type CodeConnectionDeps } from './get-code-connection';
import { recordRequirementChange } from './record-requirement-change';

const ISSUE: IssueData = {
  id: '10118',
  key: 'PAY-118',
  projectKey: 'PAY',
  status: 'In Progress',
  issueType: 'Story',
  tracked: {
    summary: 'Round limit checks to two decimals',
    description: 'Round to two decimals.',
    components: [{ name: 'Payments' }],
  },
  fixVersions: [{ name: '2.4', released: false }],
  links: [],
  subtasks: [],
};

const SHA = '7a8b9cd0e1f2a3b4c5d6e7f8091a2b3c4d5e6f70';
const UNLINKED: StoredUnlinked = {
  repo: 'changeguard-demo/payment-service',
  host: 'bitbucket',
  sha: SHA,
  at: '2026-12-15T09:20:00Z',
  message: 'Round limit checks before validation',
  branch: 'feature/118-rounding',
  author: 'acc-dev',
  files: ['src/payment/Rounding.java'],
  url: `https://bitbucket.org/changeguard-demo/payment-service/commits/${SHA}`,
};

let kv: MemoryStore;
let jira: FakeJira;
let store: CodeConnectionStore;
let links: FakeRemoteLinks;
let deps: LinkDecisionDeps;
const input = (over: Record<string, unknown> = {}) => ({
  projectKey: 'PAY',
  accountId: 'acc-qa',
  repo: UNLINKED.repo,
  sha: SHA,
  issueKey: 'PAY-118',
  ...over,
});

beforeEach(async () => {
  kv = new MemoryStore();
  jira = new FakeJira();
  jira.put(ISSUE);
  store = createCodeConnectionStore(kv);
  links = new FakeRemoteLinks();
  let n = 0;
  deps = {
    jira,
    records: createRecordStore(kv),
    config: createConfigStore(kv),
    now: () => '2026-12-17T10:00:00Z',
    newId: () => `id-${++n}`,
    codeConnection: store,
    remoteLinks: links,
    permissions: new FakeProjectPermissions(new Set(), new Set(['10118'])),
  };
  await deps.config.setProject('PAY', {
    ...DEFAULT_PROJECT_CONFIG,
    highRiskPaths: ['src/payment/**'],
  });
  await recordRequirementChange(deps, { issueId: '10118', actor: 'po' });
  await store.updateRepo(UNLINKED.repo, () => ({
    repo: UNLINKED.repo,
    host: 'bitbucket',
    firstSeenAt: UNLINKED.at,
    lastDeliveryAt: UNLINKED.at,
    deliveries: 1,
    recent: [{ sha: SHA, at: UNLINKED.at, linked: false }],
  }));
  await store.addUnlinked([UNLINKED]);
});

describe('getCodeConnection (T-1301, T-1302)', () => {
  const view = (admin: boolean, search = new FakeJiraSearch()) => {
    const d: CodeConnectionDeps = {
      search,
      records: deps.records,
      codeConnection: store,
      permissions: new FakeProjectPermissions(admin ? new Set(['PAY']) : new Set()),
      webhookUrl: async () => 'https://example.hello.atlassian-dev.net/x1/abc',
      now: () => '2026-12-17T10:00:00Z',
    };
    return getCodeConnection(d, 'PAY');
  };
  const search = () =>
    new FakeJiraSearch([
      {
        id: '10118',
        key: 'PAY-118',
        summary: ISSUE.tracked.summary as string,
        status: 'In Progress',
        statusCategory: 'indeterminate',
        assigneeAccountId: 'acc-dev',
        fixVersions: ['2.4'],
      },
      {
        id: '10200',
        key: 'PAY-200',
        summary: 'Update onboarding copy',
        status: 'To Do',
        fixVersions: [],
      },
    ]);

  it('summarises repository health and suggests the likely issue with its signals', async () => {
    const v = await view(false, search());
    expect(v.health).toMatchObject({ connected: true, commits: 1, linked: 0, share: 0 });
    expect(v.unlinkedCount).toBe(1);
    expect(v.suggestions).toEqual([
      expect.objectContaining({
        sha: SHA,
        title: UNLINKED.message,
        url: UNLINKED.url,
        suggestions: [
          expect.objectContaining({
            key: 'PAY-118',
            confidence: 'high',
            signals: ['branch', 'in-progress', 'message'],
          }),
        ],
      }),
    ]);
  });

  it('shows the webhook URL to project admins only', async () => {
    expect((await view(false)).setup).toEqual({ isAdmin: false });
    expect((await view(true)).setup).toEqual({
      isAdmin: true,
      url: 'https://example.hello.atlassian-dev.net/x1/abc',
    });
  });

  it('suggests nothing for issues the viewer cannot see (search as the user)', async () => {
    expect((await view(false, new FakeJiraSearch([]))).suggestions).toEqual([]);
  });

  it('stops suggesting a rejected pair, and a confirmed commit', async () => {
    expect(await rejectLink(deps, input())).toEqual({ ok: true, issueKey: 'PAY-118' });
    expect((await view(false, search())).suggestions).toEqual([]);
  });
});

describe('confirmLink', () => {
  it('adds a remote link as the user, applies the commit to the issue and counts it as linked', async () => {
    expect(await confirmLink(deps, input())).toEqual({ ok: true, issueKey: 'PAY-118' });
    expect([...links.links.entries()]).toEqual([
      [
        `PAY-118|changeguard:commit:${UNLINKED.repo}:${SHA}`,
        {
          globalId: `changeguard:commit:${UNLINKED.repo}:${SHA}`,
          url: UNLINKED.url,
          title: 'Commit 7a8b9cd',
          summary: `${UNLINKED.repo}: ${UNLINKED.message}`,
        },
      ],
    ]);
    const r = (await deps.records.load('PAY', '10118'))!;
    expect(r.code.events).toEqual([
      expect.objectContaining({
        sha: SHA,
        type: 'push',
        files: ['src/payment/Rounding.java'],
        highRisk: true,
      }),
    ]);
    expect(r.audit.at(-1)).toMatchObject({ type: 'code', by: 'acc-qa' });
    expect(await store.unlinked()).toEqual([]);
    expect((await store.repos())[0]!.recent[0]!.linked).toBe(true);
    expect(await store.areas('PAY')).toEqual({
      Payments: { 'payment-service/src/payment/': 1 },
    });
  });

  it('is idempotent: confirming again changes nothing', async () => {
    await confirmLink(deps, input());
    const before = await deps.records.load('PAY', '10118');
    expect(await confirmLink(deps, input())).toEqual({
      ok: true,
      issueKey: 'PAY-118',
      already: true,
    });
    expect(links.calls).toBe(1);
    expect(await deps.records.load('PAY', '10118')).toEqual(before);
  });

  it('applies a PR the same way as its own webhook would', async () => {
    await store.addUnlinked([
      {
        ...UNLINKED,
        sha: 'f'.repeat(12),
        prId: 60,
        url: 'https://bitbucket.org/changeguard-demo/payment-service/pull-requests/60',
        pr: { id: 60, title: 'Round checks', state: 'OPEN', action: 'opened' },
      },
    ]);
    expect(await confirmLink(deps, input({ sha: 'f'.repeat(12), prId: 60 }))).toMatchObject({
      ok: true,
    });
    const r = (await deps.records.load('PAY', '10118'))!;
    expect(r.code.prs).toEqual([expect.objectContaining({ id: 60, state: 'OPEN' })]);
    expect([...links.links.keys()]).toEqual([
      'PAY-118|changeguard:pr:changeguard-demo/payment-service:60',
    ]);
  });

  it('tells a PR from a commit with the same id (prId in the request)', async () => {
    const pr: StoredUnlinked = {
      ...UNLINKED,
      prId: 60,
      url: 'https://bitbucket.org/changeguard-demo/payment-service/pull-requests/60',
      pr: { id: 60, title: 'Round checks', state: 'OPEN', action: 'opened' },
    };
    await store.addUnlinked([pr]);
    expect(await store.unlinked()).toHaveLength(2);
    expect(await confirmLink(deps, input({ prId: 60 }))).toEqual({ ok: true, issueKey: 'PAY-118' });
    const r = (await deps.records.load('PAY', '10118'))!;
    expect(r.code.prs.map((p) => p.id)).toEqual([60]);
    // only the PR left the list; the commit with the same id is still there
    expect((await store.unlinked()).map((u) => u.pr?.id)).toEqual([undefined]);
    // confirming the commit is not "already confirmed"
    expect(await confirmLink(deps, input())).toEqual({ ok: true, issueKey: 'PAY-118' });
    // (its code is the PR head the record already has, so no second event is added)
    expect(await store.unlinked()).toEqual([]);
    expect(await confirmLink(deps, input({ prId: 60 }))).toMatchObject({ already: true });
    expect(await confirmLink(deps, input({ prId: 'x' }))).toEqual({ ok: false, reason: 'invalid' });
  });

  it('checks permission before saying a link was already confirmed', async () => {
    await confirmLink(deps, input());
    deps.permissions = new FakeProjectPermissions();
    expect(await confirmLink(deps, input())).toEqual({ ok: false, reason: 'forbidden' });
  });

  it('refuses users who cannot edit the issue, unknown issues and other projects', async () => {
    deps.permissions = new FakeProjectPermissions();
    expect(await confirmLink(deps, input())).toEqual({ ok: false, reason: 'forbidden' });
    expect(await rejectLink(deps, input())).toEqual({ ok: false, reason: 'forbidden' });
    expect(await confirmLink(deps, input({ issueKey: 'PAY-999' }))).toEqual({
      ok: false,
      reason: 'not-found',
    });
    expect(await confirmLink(deps, input({ issueKey: 'OPS-1' }))).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(await confirmLink(deps, input({ sha: 'not a sha' }))).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(links.calls).toBe(0);
  });

  it('changes nothing when Jira refuses the remote link', async () => {
    links.failWith = new JiraError(403, '/remotelink', 'no');
    expect(await confirmLink(deps, input())).toEqual({ ok: false, reason: 'forbidden' });
    expect((await deps.records.load('PAY', '10118'))!.code.events).toEqual([]);
    expect(await store.unlinked()).toHaveLength(1);
  });
});
