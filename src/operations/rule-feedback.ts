/**
 * "Not relevant here" (FR-29, T-0603): lower a fired rule's weight by 0.25 for the whole project
 * (`config:{projectKey}` ruleWeights, through the same validation as the settings page), log it
 * in `feedback:{projectKey}` and in the issue's history, re-assess the issue so the score drops
 * at once, and offer undo.
 *
 * Who may do it: the weight changes scoring for the whole project, so it is checked on the server,
 * as the user, that they can edit this issue or administer the project (mypermissions,
 * read:jira-work). Viewers who cannot edit the issue are refused. Undo is allowed to the person
 * who gave the feedback (with the same permission check).
 */
import type { ProjectPermissionsPort } from '../adapters/jira/permissions';
import type { RuleFeedback, RuleFeedbackLog } from '../adapters/storage/rule-feedback';
import type { AccountId, IssueRecord, ProjectConfig } from '../core/types';
import { copy } from '../shared/copy';
import type { TrackingDeps } from './deps';
import { currentRecord } from './open-issue';
import { refreshIssue } from './refresh-issue';
import { acFieldFor, ensureSetup } from './setup';
import { SETTINGS_LIMITS, validateProjectSettings } from './update-project-settings';

export const FEEDBACK_STEP = 0.25;

export interface RuleFeedbackDeps extends TrackingDeps {
  /** Must act as the user (asUser). */
  permissions: ProjectPermissionsPort;
  feedback: RuleFeedbackLog;
}

export type RuleFeedbackOutcome =
  'lowered' | 'undone' | 'forbidden' | 'not-fired' | 'nothing-to-do';

export interface RuleFeedbackResult {
  outcome: RuleFeedbackOutcome;
  record?: IssueRecord;
  rule?: string;
  from?: number;
  to?: number;
}

/** Weight after one more "Not relevant here". Pure. */
export const lowered = (weight: number): number =>
  Math.max(SETTINGS_LIMITS.minWeight, Math.round((weight - FEEDBACK_STEP) * 100) / 100);

/** Feedback on this issue by `viewer` that can still be undone, newest first. Pure. */
export const undoableFeedback = (
  list: readonly RuleFeedback[],
  issueId: string,
  viewer: AccountId | undefined,
): RuleFeedback[] =>
  viewer
    ? list
        .filter((f) => f.issueId === issueId && f.by === viewer && !f.undone)
        .sort((a, b) => b.at.localeCompare(a.at))
    : [];

async function allowed(deps: RuleFeedbackDeps, issueId: string): Promise<boolean> {
  try {
    return await deps.permissions.canEditIssueOrAdminister(issueId);
  } catch (err) {
    // Fail closed.
    deps.log?.(
      `ChangeGuard rule feedback ${issueId}: permission check failed (${err instanceof Error ? err.message : String(err)})`,
    );
    return false;
  }
}

async function setWeight(
  deps: RuleFeedbackDeps,
  projectKey: string,
  current: ProjectConfig,
  rule: string,
  weight: number,
): Promise<ProjectConfig> {
  const checked = validateProjectSettings({ ruleWeights: { [rule]: weight } }, current);
  if (!checked.ok) throw new Error(`Rule weight ${rule}=${weight} is not valid.`);
  await deps.config.setProject(projectKey, checked.config);
  return checked.config;
}

async function reassess(
  deps: RuleFeedbackDeps,
  record: IssueRecord,
  project: ProjectConfig,
  audit: IssueRecord['audit'][number],
): Promise<IssueRecord> {
  const global = await ensureSetup(deps);
  const issue = await deps.jira.getIssue(record.issueId, acFieldFor(global, project));
  return refreshIssue(deps, record, issue, project, [audit]);
}

export async function markRuleNotRelevant(
  deps: RuleFeedbackDeps,
  input: { issueId: string; accountId: AccountId; rule: string },
): Promise<RuleFeedbackResult> {
  if (!input.accountId) throw new Error('Feedback needs the signed-in user.');
  const record = await currentRecord(deps, input.issueId);
  if (!record.assessment?.rules.some((r) => r.id === input.rule)) return { outcome: 'not-fired' };
  if (!(await allowed(deps, record.issueId))) return { outcome: 'forbidden' };

  const project = await deps.config.getProject(record.projectKey);
  const from = project.ruleWeights[input.rule] ?? 1;
  const to = lowered(from);
  if (to === from) return { outcome: 'nothing-to-do', from, to };
  const next = await setWeight(deps, record.projectKey, project, input.rule, to);
  const now = deps.now();
  await deps.feedback.add(record.projectKey, {
    id: deps.newId(),
    rule: input.rule,
    from,
    to,
    by: input.accountId,
    at: now,
    issueId: record.issueId,
    issueKey: record.issueKey,
  });
  const saved = await reassess(deps, record, next, {
    at: now,
    type: 'rule-feedback',
    by: input.accountId,
    detail: copy.ruleFeedback.audit(input.rule, from, to),
  });
  deps.log?.(`ChangeGuard ${record.issueKey}: ${input.rule} weight ${from} → ${to} (not relevant)`);
  return { outcome: 'lowered', record: saved, rule: input.rule, from, to };
}

export async function undoRuleFeedback(
  deps: RuleFeedbackDeps,
  input: { issueId: string; accountId: AccountId; feedbackId: string },
): Promise<RuleFeedbackResult> {
  const record = await currentRecord(deps, input.issueId);
  const entry = undoableFeedback(
    await deps.feedback.list(record.projectKey),
    record.issueId,
    input.accountId,
  ).find((f) => f.id === input.feedbackId);
  if (!entry) return { outcome: 'nothing-to-do' };
  if (!(await allowed(deps, record.issueId))) return { outcome: 'forbidden' };

  const project = await deps.config.getProject(record.projectKey);
  const current = project.ruleWeights[entry.rule] ?? 1;
  const restored = Math.min(SETTINGS_LIMITS.maxWeight, current + (entry.from - entry.to));
  const next = await setWeight(deps, record.projectKey, project, entry.rule, restored);
  const now = deps.now();
  await deps.feedback.markUndone(record.projectKey, entry.id, { by: input.accountId, at: now });
  const saved = await reassess(deps, record, next, {
    at: now,
    type: 'undo',
    by: input.accountId,
    detail: copy.ruleFeedback.undoAudit(entry.rule, current, restored),
  });
  return { outcome: 'undone', record: saved, rule: entry.rule, from: current, to: restored };
}
