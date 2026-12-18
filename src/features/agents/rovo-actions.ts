/**
 * Rovo actions (T-1402) and MCP tools (T-1404): one Forge function per action, each a thin
 * wrapper over a shared operation. Every Jira call is made as the user who asked (asUser), so
 * answers never include issues they cannot open. Writes happen only in
 * createRemediationTasks, after the user confirms.
 */
import { JiraError } from '../../adapters/jira/client';
import { getChangeImpact } from '../../operations/get-change-impact';
import { createRemediationTasks, testsToRetest } from '../../operations/create-remediation-tasks';
import { draftTestUpdates } from '../../operations/draft-test-updates';
import { findEchoes } from '../../operations/find-echoes';
import { getChangeImpactReport } from '../../operations/get-change-impact';
import { getCodeActivity } from '../../operations/get-code-activity';
import { getRequirementHistory } from '../../operations/get-requirement-history';
import { getRetestPlan } from '../../operations/get-retest-plan';
import { listStaleApprovals } from '../../operations/list-stale-approvals';
import { notifyApprovers } from '../../operations/notify-approvers';
import {
  agentDeps,
  notifyDeps,
  remediationDeps,
  siteUrlAsUser,
  staleListDeps,
} from '../../operations/production-deps';
import { staleSignOffs } from '../../operations/stale-comment';
import { copy } from '../../shared/copy';
import {
  accountIdFrom,
  bandFrom,
  cloudIdFrom,
  driftTypeFrom,
  fixVersionFrom,
  flagFrom,
  issueKeyFrom,
  projectKeyFrom,
  siteUrlFrom,
  type Parsed,
} from './inputs';

const e = copy.agent.errors;

export type ActionResult = ({ ok: true } & Record<string, unknown>) | { ok: false; error: string };

/** Run an operation; turn failures into a plain message the agent can relay. */
export async function run(
  name: string,
  subject: string,
  work: () => Promise<object>,
): Promise<ActionResult> {
  try {
    return { ok: true, ...(await work()) };
  } catch (err) {
    console.error(`ChangeGuard action ${name} failed for ${subject}`, err);
    if (err instanceof JiraError && [400, 401, 403, 404].includes(err.status)) {
      return { ok: false, error: e.notFound(subject) };
    }
    return { ok: false, error: e.failed };
  }
}

/** A read action keyed by issue. */
const byIssue =
  (
    name: string,
    op: (input: { issueKey: string; siteUrl?: string }, cloudId?: string) => Promise<object>,
  ) =>
  async (payload: unknown): Promise<ActionResult> => {
    const key = issueKeyFrom(payload);
    if (!key.ok) return { ok: false, error: key.error };
    const siteUrl = siteUrlFrom(payload) ?? (await siteUrlAsUser());
    return run(name, key.value, () =>
      op({ issueKey: key.value, ...(siteUrl ? { siteUrl } : {}) }, cloudIdFrom(payload)),
    );
  };

export const getChangeImpactAction = byIssue('getChangeImpact', (i, cloudId) =>
  getChangeImpactReport(agentDeps(cloudId), i),
);
export const getRequirementHistoryAction = byIssue('getRequirementHistory', (i, cloudId) =>
  getRequirementHistory(agentDeps(cloudId), i),
);
export const getCodeActivityAction = byIssue('getCodeActivity', (i, cloudId) =>
  getCodeActivity(agentDeps(cloudId), i),
);
export const getRetestPlanAction = byIssue('getRetestPlan', (i, cloudId) =>
  getRetestPlan(agentDeps(cloudId), i),
);
export const findEchoesAction = byIssue('findEchoes', (i, cloudId) =>
  findEchoes(agentDeps(cloudId), i),
);
export const draftTestUpdatesAction = byIssue('draftTestUpdates', (i, cloudId) =>
  draftTestUpdates(agentDeps(cloudId), i),
);

const firstError = (...parsed: Parsed<unknown>[]) =>
  parsed.find((p): p is { ok: false; error: string } => !p.ok);

export async function listStaleApprovalsAction(payload: unknown): Promise<ActionResult> {
  const project = projectKeyFrom(payload);
  const fixVersion = fixVersionFrom(payload);
  const band = bandFrom(payload);
  const drift = driftTypeFrom(payload);
  const bad = firstError(project, fixVersion, band, drift);
  if (bad || !project.ok || !fixVersion.ok || !band.ok || !drift.ok) {
    return { ok: false, error: bad?.error ?? e.failed };
  }
  const siteUrl = siteUrlFrom(payload) ?? (await siteUrlAsUser());
  return run('listStaleApprovals', project.value, () =>
    listStaleApprovals(staleListDeps(), {
      projectKey: project.value,
      ...(fixVersion.value ? { fixVersion: fixVersion.value } : {}),
      ...(band.value ? { band: band.value } : {}),
      ...(drift.value ? { driftType: drift.value } : {}),
      ...(siteUrl ? { siteUrl } : {}),
    }),
  );
}

export async function createRemediationTasksAction(
  payload: unknown,
  context: unknown,
): Promise<ActionResult> {
  const key = issueKeyFrom(payload);
  if (!key.ok) return { ok: false, error: key.error };
  const accountId = accountIdFrom(context);
  if (!accountId) return { ok: false, error: e.noUser };
  const siteUrl = siteUrlFrom(payload) ?? (await siteUrlAsUser());
  const confirmed = flagFrom(payload, 'confirmed', false);
  const shouldNotify = flagFrom(payload, 'notifyApprovers', true);
  return run('createRemediationTasks', key.value, async () => {
    const deps = remediationDeps();
    if (!confirmed) {
      // Preview only: nothing is written until the user says yes and the agent sends confirmed.
      const { record } = await getChangeImpact(deps, key.value);
      return {
        issueKey: record.issueKey,
        confirmed: false,
        outcome: 'confirmation-needed',
        ...(siteUrl ? { link: `${siteUrl}/browse/${record.issueKey}` } : {}),
        wouldCreate: testsToRetest(record).map((t) => ({ test: t.key, title: t.title })),
        wouldNotify: shouldNotify ? staleSignOffs(record).roles : [],
      };
    }
    const result = await createRemediationTasks(deps, {
      issueId: key.value,
      confirm: true,
      accountId,
    });
    // Preserve task results even if the optional comment fails. A retry is safe for both.
    let notification: string = 'not-requested';
    if (shouldNotify) {
      try {
        const notice = await notifyApprovers(notifyDeps(), { issueId: key.value, accountId });
        notification = notice.outcome;
      } catch (err) {
        notification = 'failed';
        console.error(`ChangeGuard could not notify approvers for ${key.value}`, err);
      }
    }
    return {
      issueKey: result.record.issueKey,
      confirmed: true,
      outcome: result.outcome,
      created: result.created,
      existing: result.existing,
      failed: result.failed,
      unlinked: result.unlinked,
      notification,
      ...(siteUrl ? { link: `${siteUrl}/browse/${result.record.issueKey}` } : {}),
    };
  });
}
