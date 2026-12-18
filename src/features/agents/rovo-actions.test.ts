import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { agentWorld, type AgentWorld } from '../../../test/fixtures/agent';
import { JiraError } from '../../adapters/jira/client';

let world: AgentWorld;

vi.mock('../../operations/production-deps', () => ({
  agentDeps: () => world.deps,
  notifyDeps: () => world.deps,
  remediationDeps: () => world.deps,
  staleListDeps: () => ({ search: world.search, records: world.deps.records }),
  siteUrlAsUser: async () => 'https://site-from-jira.atlassian.net',
}));

const actions = await import('./rovo-actions');

beforeEach(async () => {
  world = await agentWorld();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('Rovo actions', () => {
  it('get change impact answers for the issue the chat was opened on', async () => {
    const out = await actions.getChangeImpactAction({
      context: {
        jira: { issueKey: 'PAY-102', url: 'https://example.atlassian.net/browse/PAY-102' },
      },
    });
    expect(out).toMatchObject({
      ok: true,
      issue: { key: 'PAY-102', url: 'https://example.atlassian.net/browse/PAY-102' },
    });
  });

  it('links to this site even when the chat has no issue open', async () => {
    const out = await actions.getChangeImpactAction({ issueKey: 'PAY-102' });
    expect(out).toMatchObject({
      ok: true,
      issue: { key: 'PAY-102', url: 'https://site-from-jira.atlassian.net/browse/PAY-102' },
    });
  });

  it('asks for a key instead of guessing', async () => {
    expect(await actions.getRetestPlanAction({})).toEqual({
      ok: false,
      error: 'Give a Jira issue key such as PAY-102.',
    });
    expect(
      await actions.listStaleApprovalsAction({ projectKey: 'PAY', band: 'Severe' }),
    ).toMatchObject({ ok: false });
  });

  it('turns a Jira permission error into a plain message', async () => {
    world.deps.jira.getIssue = async () => {
      throw new JiraError(404, '/rest/api/3/issue/PAY-404', 'not found');
    };
    expect(await actions.getCodeActivityAction({ issueKey: 'PAY-404' })).toEqual({
      ok: false,
      error: 'ChangeGuard could not read PAY-404. Check the key and that you can open it.',
    });
  });

  it('create remediation tasks writes nothing until confirmed, and takes the user from the context', async () => {
    const preview = await actions.createRemediationTasksAction(
      { issueKey: 'PAY-102' },
      { accountId: 'qa-lead' },
    );
    expect(preview).toMatchObject({ ok: true, outcome: 'confirmation-needed' });
    expect(world.tasks.tasks).toHaveLength(0);

    expect(
      await actions.createRemediationTasksAction({ issueKey: 'PAY-102', confirmed: true }, {}),
    ).toMatchObject({ ok: false });

    const done = await actions.createRemediationTasksAction(
      { issueKey: 'PAY-102', confirmed: true, notifyApprovers: false },
      { accountId: 'qa-lead' },
    );
    expect(done).toMatchObject({ ok: true, outcome: 'created' });
    expect(world.comments.comments).toHaveLength(0);
  });

  it('previews the approvers and sends the optional comment once on confirmation', async () => {
    const context = { accountId: 'qa-lead' };
    const preview = await actions.createRemediationTasksAction({ issueKey: 'PAY-102' }, context);
    expect(preview).toMatchObject({ ok: true, wouldNotify: expect.arrayContaining(['QA']) });
    expect(world.comments.comments).toHaveLength(0);

    const input = { issueKey: 'PAY-102', confirmed: true };
    expect(await actions.createRemediationTasksAction(input, context)).toMatchObject({
      ok: true,
      notification: 'notified',
    });
    expect(await actions.createRemediationTasksAction(input, context)).toMatchObject({
      ok: true,
      notification: 'already-notified',
    });
    expect(world.comments.comments).toHaveLength(1);
  });

  it('every read action returns data for PAY-102', async () => {
    for (const act of [
      actions.getRequirementHistoryAction,
      actions.getCodeActivityAction,
      actions.getRetestPlanAction,
      actions.findEchoesAction,
      actions.draftTestUpdatesAction,
    ]) {
      expect(await act({ issueKey: 'PAY-102' })).toMatchObject({ ok: true });
    }
    world.search.issues = [
      { id: '10102', key: 'PAY-102', summary: 's', status: 'QA Approved', fixVersions: [] },
    ];
    expect(await actions.listStaleApprovalsAction({ projectKey: 'PAY' })).toMatchObject({
      ok: true,
      staleCount: 1,
    });
  });
});

describe('manifest', () => {
  const manifest = readFileSync('manifest.yml', 'utf8');
  const index = readFileSync('src/index.ts', 'utf8');
  const KEYS = [
    'get-change-impact',
    'list-stale-approvals',
    'get-requirement-history',
    'get-code-activity',
    'get-retest-plan',
    'find-echoes',
    'draft-test-updates',
    'create-remediation-tasks',
  ];

  it('declares eight actions, only remediation with CREATE, all on the agent and the MCP server', () => {
    for (const key of KEYS) {
      expect(manifest).toContain(`    - key: ${key}\n`);
      expect(manifest.match(new RegExp(`^        - ${key}$`, 'gm'))).toHaveLength(2);
    }
    expect(manifest.match(/actionVerb: GET/g)).toHaveLength(7);
    expect(manifest.match(/actionVerb: CREATE/g)).toHaveLength(1);
  });

  it('every handler is exported from src/index.ts', () => {
    for (const [, name] of manifest.matchAll(/handler: index\.(\w+)/g))
      expect(index).toContain(name);
  });
});
