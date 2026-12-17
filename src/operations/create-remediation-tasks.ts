/**
 * "Create retest tasks" (FR-23, T-1001): after the user confirms, create one Jira Task per
 * affected test in the impact set, linked to the story with "Relates". Runs as the user (asUser):
 * only tests the user can see are used, and the tasks are created in their name. Idempotent per
 * requirement version + code state through `remediation:{issueId}`: a second click creates
 * nothing, and a retry after a partial failure creates only the missing tasks.
 * Shared by the issue panel and the Rovo/MCP action of the same name.
 */
import type { JiraTasksPort } from '../adapters/jira/tasks';
import type { RemediationLog } from '../adapters/storage/remediations';
import { captureBaseline } from '../core/code/baseline';
import type { AccountId, ImpactItem, IssueRecord } from '../core/types';
import { copy } from '../shared/copy';
import { getChangeImpact, type ChangeImpactDeps } from './get-change-impact';
import { notificationKey, staleSignOffs } from './stale-comment';

export interface RemediationDeps extends ChangeImpactDeps {
  /** Must act as the user (asUser). */
  tasks: JiraTasksPort;
  remediations: RemediationLog;
}

export interface RemediationInput {
  issueId: string;
  /** The user confirmed in the panel or in Rovo. Nothing is written without it. */
  confirm: true;
  /** The signed-in user, for the history entry (resolver or Rovo context, never a payload). */
  accountId?: AccountId;
}

export type RemediationOutcome = 'created' | 'already-created' | 'nothing-to-retest';

export interface RetestTask {
  test: string;
  task: string;
}

export interface RemediationResult {
  outcome: RemediationOutcome;
  /** Tasks created by this call. */
  created: RetestTask[];
  /** Tasks created earlier for the same version + code state. */
  existing: RetestTask[];
  /** Test keys whose task could not be created (a retry creates only these). */
  failed: string[];
  record: IssueRecord;
}

/** Tests in the impact set that name an issue, in impact order (changed AC first). Pure. */
export const testsToRetest = (record: IssueRecord): ImpactItem[] => {
  const seen = new Set<string>();
  return (record.assessment?.impact ?? []).filter((i) => {
    if (i.kind !== 'test' || !i.key || seen.has(i.key)) return false;
    seen.add(i.key);
    return true;
  });
};

/** Summary and description of one retest task. Pure. */
export function retestTask(record: IssueRecord, test: ImpactItem) {
  const version = record.versions[record.versions.length - 1]?.v ?? 0;
  const { roles } = staleSignOffs(record);
  const causes = [...new Set(record.assessment?.drift ?? [])];
  return {
    projectKey: record.projectKey,
    summary: copy.remediation.taskSummary(test.key!, record.issueKey, version),
    description: [
      [{ text: copy.remediation.taskWhy(record.issueKey, version, causes, roles) }],
      [{ text: copy.remediation.taskTest(test.key!, test.title, test.covers ?? []) }],
      [{ text: copy.remediation.taskNext }],
    ],
  };
}

export async function createRemediationTasks(
  deps: RemediationDeps,
  input: RemediationInput,
): Promise<RemediationResult> {
  if (input.confirm !== true) throw new Error('Retest tasks are created only after confirmation.');
  const { record } = await getChangeImpact(deps, input.issueId);
  const tests = testsToRetest(record);
  const latest = record.versions[record.versions.length - 1];
  if (!tests.length || !latest) {
    return { outcome: 'nothing-to-retest', created: [], existing: [], failed: [], record };
  }

  const key = notificationKey(latest.v, captureBaseline(record.code));
  const done = await deps.remediations.created(record.issueId, key);
  const existing: RetestTask[] = [];
  const created: RetestTask[] = [];
  const failed: string[] = [];
  for (const test of tests) {
    const testKey = test.key!;
    if (done[testKey]) {
      existing.push({ test: testKey, task: done[testKey] });
      continue;
    }
    let task: string;
    try {
      task = (await deps.tasks.createTask(retestTask(record, test))).key;
    } catch (err) {
      failed.push(testKey);
      deps.log?.(
        `ChangeGuard ${record.issueKey}: retest task for ${testKey} not created (${err instanceof Error ? err.message : String(err)})`,
      );
      continue;
    }
    // Remember before linking, so a failed link never leads to a second task.
    await deps.remediations.remember(record.issueId, key, testKey, task);
    created.push({ test: testKey, task });
    try {
      await deps.tasks.linkRelates(task, record.issueKey);
    } catch (err) {
      deps.log?.(
        `ChangeGuard ${record.issueKey}: ${task} not linked (${err instanceof Error ? err.message : String(err)})`,
      );
    }
  }

  if (!created.length) {
    if (failed.length) throw new Error(`No retest task could be created for ${record.issueKey}.`);
    return { outcome: 'already-created', created, existing, failed, record };
  }
  // `record` has hidden items removed for this user; append to the stored one instead.
  const stored = (await deps.records.load(record.projectKey, record.issueId)) ?? record;
  const saved = await deps.records.save({
    ...stored,
    audit: [
      ...stored.audit,
      {
        at: deps.now(),
        type: 'remediation',
        ...(input.accountId ? { by: input.accountId } : {}),
        detail: copy.remediation.audit(
          created.map((c) => c.task),
          created.map((c) => c.test),
          latest.v,
        ),
      },
    ],
  });
  return {
    outcome: 'created',
    created,
    existing,
    failed,
    record: { ...record, audit: saved.audit },
  };
}
