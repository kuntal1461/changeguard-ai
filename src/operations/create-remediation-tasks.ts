/**
 * createRemediationTasks (FR-19, FR-18, FR-30): one Jira Task per test in the retest plan,
 * linked "relates to" the story and the test, plus one comment asking the stale approvers to
 * re-approve. Writes only when `confirmed` is true (the user said yes); otherwise it returns
 * what it would create. Idempotent per requirement version + code state: running it again
 * creates only the tasks still missing, and the comment is sent once.
 */
import type { CommentPart } from '../adapters/jira/comments';
import type { JiraTasksPort } from '../adapters/jira/tasks';
import type { RemediationLog } from '../adapters/storage/remediations';
import { captureBaseline } from '../core/code/baseline';
import type { AccountId } from '../core/types';
import { copy } from '../shared/copy';
import { issueRef, latestVersion } from './citations';
import type { ChangeImpactDeps } from './get-change-impact';
import { getChangeImpact } from './get-change-impact';
import { retestPlan } from './get-retest-plan';
import {
  notificationKey,
  notifyApprovers,
  type NotifyDeps,
  type NotifyOutcome,
} from './notify-approvers';

export interface RemediationDeps extends ChangeImpactDeps, NotifyDeps {
  /** Must act as the user (asUser), so the tasks are theirs. */
  tasks: JiraTasksPort;
  remediations: RemediationLog;
}

export interface RemediationInput {
  issueKey: string;
  /** From the action context, never from the agent's inputs. */
  accountId: AccountId;
  /** True only after the user confirmed. */
  confirmed: boolean;
  /** Also add the re-approval comment (default true). */
  notifyApprovers?: boolean;
  siteUrl?: string;
}

export type RemediationOutcome =
  'confirmation-needed' | 'created' | 'already-created' | 'nothing-stale' | 'no-tests';

export interface RemediationResult {
  issue: { key: string; url?: string };
  version: number;
  outcome: RemediationOutcome;
  message?: string;
  /** Before confirmation: the tasks that would be created. */
  wouldCreate?: Array<{ test: string; summary: string; reason: string }>;
  alreadyCreated?: Array<{ test: string; task: string }>;
  wouldAskToReapprove?: boolean;
  tasks: Array<{ test: string; task: string; url?: string; created: boolean }>;
  reapprovalComment?: { outcome: NotifyOutcome; roles: string[] };
}

export async function createRemediationTasks(
  deps: RemediationDeps,
  input: RemediationInput,
): Promise<RemediationResult> {
  const impact = await getChangeImpact(deps, input.issueKey);
  const { record } = impact;
  const plan = retestPlan(impact, input.siteUrl);
  const latest = latestVersion(record);
  const version = latest?.v ?? 0;
  const tests = plan.steps.flatMap((s) =>
    s.kind === 'test' && 'key' in s && s.key ? [{ key: s.key, reason: s.reason }] : [],
  );
  const notify = input.notifyApprovers !== false;
  const base = { issue: issueRef(record.issueKey, input.siteUrl), version };

  if (!plan.anythingStale || !latest) {
    return {
      ...base,
      outcome: 'nothing-stale',
      message: copy.agent.remediation.nothingStale,
      tasks: [],
    };
  }

  const driftKey = notificationKey(version, captureBaseline(record.code));
  const already = await deps.remediations.created(record.issueId, driftKey);
  const summary = (testKey: string) =>
    copy.remediationTask.summary(testKey, record.issueKey, version);

  if (!input.confirmed) {
    return {
      ...base,
      outcome: 'confirmation-needed',
      message: copy.agent.remediation.confirmFirst,
      wouldCreate: tests
        .filter((t) => !already[t.key])
        .map((t) => ({ test: t.key, summary: summary(t.key), reason: t.reason })),
      alreadyCreated: Object.entries(already).map(([test, task]) => ({ test, task })),
      wouldAskToReapprove: notify,
      tasks: [],
    };
  }

  const tasks: Array<{ test: string; task: string; url?: string; created: boolean }> = [];
  const made: string[] = [];
  for (const t of tests) {
    const testKey = t.key;
    const existing = already[testKey];
    if (existing) {
      tasks.push({ test: testKey, ...taskRef(existing, input.siteUrl), created: false });
      continue;
    }
    const body: CommentPart[][] = [
      [{ text: copy.remediationTask.body(testKey, record.issueKey, t.reason) }],
      [{ text: copy.remediationTask.closing }],
    ];
    const { key } = await deps.tasks.createTask(record.projectKey, summary(testKey), body);
    // Remember before linking, so a failed link never creates a second task.
    await deps.remediations.remember(record.issueId, driftKey, testKey, key);
    await deps.tasks.relate(key, record.issueKey);
    await deps.tasks.relate(key, testKey);
    tasks.push({ test: testKey, ...taskRef(key, input.siteUrl), created: true });
    made.push(key);
  }

  if (made.length) {
    const fresh = await deps.records.load(record.projectKey, record.issueId);
    if (fresh) {
      await deps.records.save({
        ...fresh,
        audit: [
          ...fresh.audit,
          {
            at: deps.now(),
            type: 'remediation',
            by: input.accountId,
            detail: copy.remediationTask.audit(made, version),
          },
        ],
      });
    }
  }

  let comment: { outcome: NotifyOutcome; roles: string[] } | undefined;
  if (notify) {
    const out = await notifyApprovers(deps, {
      issueId: record.issueId,
      accountId: input.accountId,
    });
    comment = { outcome: out.outcome, roles: out.roles };
  }

  const outcome: RemediationOutcome = !tests.length
    ? 'no-tests'
    : made.length
      ? 'created'
      : 'already-created';
  return {
    ...base,
    outcome,
    ...(outcome === 'no-tests' ? { message: copy.agent.remediation.noTests } : {}),
    tasks,
    ...(comment ? { reapprovalComment: comment } : {}),
  };
}

function taskRef(key: string, siteUrl?: string) {
  const ref = issueRef(key, siteUrl);
  return { task: ref.key, ...('url' in ref ? { url: ref.url } : {}) };
}
