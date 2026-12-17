/**
 * "Mark as not material" and the two undos (FR-23, T-1003; PRD "Approval lifecycle"):
 *   - markNotMaterial: every stale or "check" sign-off goes back to valid, with the required
 *     reason, covering the changes up to now (core `dismiss`); logged as a `dismissal`.
 *   - undoNotMaterial: reverses the latest such decision (core `undoDismissal`); logged as `undo`.
 *   - undoReapproval: removes the latest "Re-approve current state" sign-off and restores the
 *     stale one it replaced (core `undoEvidence`); logged as `undo`.
 * Each runs as the signed-in user (resolver context, never the payload), re-assesses and stores
 * the record and the issue property. An undo is allowed only to the person who made the decision.
 * Nothing is written to Jira except the issue property.
 */
import { dismiss, undoDismissal, undoEvidence } from '../core/evidence/lifecycle';
import { roleLabel } from '../core/summary/property-summary';
import type { AccountId, AuditEntry, Evidence, IssueRecord } from '../core/types';
import { copy } from '../shared/copy';
import type { TrackingDeps } from './deps';
import { currentRecord } from './open-issue';
import { refreshIssue } from './refresh-issue';
import { cleanReason } from './save-change-reason';
import { ensureSetup } from './setup';
import { BUTTON_SOURCE } from './sign-off-version';

export type DecisionOutcome = 'done' | 'nothing-to-do';

const roles = (list: readonly Evidence[]) => [...new Set(list.map((e) => roleLabel(e.kind)))];

/** Sign-offs a "not material" decision would cover. Pure. */
export const dismissible = (record: IssueRecord): Evidence[] =>
  record.evidence.filter((e) => e.state === 'stale' || e.state === 'possibly-stale');

/** The latest "not material" decision still in force, if `viewer` made it. Pure. */
export function undoableDismissal(
  record: IssueRecord,
  viewer: AccountId | undefined,
): { at: string; evidence: Evidence[] } | null {
  const dismissed = record.evidence.filter((e) => e.state === 'valid' && e.dismissal);
  if (!viewer || !dismissed.length) return null;
  const at = dismissed
    .map((e) => e.dismissal!.at)
    .reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a));
  const latest = dismissed.filter((e) => e.dismissal!.at === at);
  return latest.every((e) => e.dismissal!.by === viewer) ? { at, evidence: latest } : null;
}

/** The latest "Re-approve current state" sign-off by `viewer` that replaced a stale one. Pure. */
export function undoableReapproval(
  record: IssueRecord,
  viewer: AccountId | undefined,
): Evidence | null {
  if (!viewer) return null;
  const candidates = record.evidence.filter(
    (e) =>
      e.state === 'valid' &&
      e.source === BUTTON_SOURCE &&
      e.by === viewer &&
      record.evidence.some(
        (x) =>
          x.supersededBy?.id === e.id &&
          (x.supersededBy.prior === 'stale' || x.supersededBy.prior === 'possibly-stale'),
      ),
  );
  return candidates.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0] ?? null;
}

async function save(
  deps: TrackingDeps,
  issueId: string,
  record: IssueRecord,
  evidence: Evidence[],
  audit: AuditEntry,
): Promise<IssueRecord> {
  const global = await ensureSetup(deps);
  const issue = await deps.jira.getIssue(issueId, global.acFieldId);
  const project = await deps.config.getProject(issue.projectKey);
  return refreshIssue(deps, { ...record, evidence }, issue, project, [audit]);
}

export async function markNotMaterial(
  deps: TrackingDeps,
  input: { issueId: string; accountId: AccountId; reason: string },
): Promise<{ record: IssueRecord; outcome: DecisionOutcome; roles: string[] }> {
  if (!input.accountId) throw new Error('A decision needs the signed-in user.');
  const reason = cleanReason(typeof input.reason === 'string' ? input.reason : '');
  if (!reason) throw new Error('A reason is required.');
  const record = await currentRecord(deps, input.issueId);
  const targets = dismissible(record);
  const latest = record.versions[record.versions.length - 1];
  if (!targets.length || !latest) return { record, outcome: 'nothing-to-do', roles: [] };

  const now = deps.now();
  const ids = new Set(targets.map((e) => e.id));
  const evidence = record.evidence.map((e) =>
    ids.has(e.id)
      ? dismiss(e, { by: input.accountId, at: now, reason, currentVersion: latest.v })
      : e,
  );
  const r = roles(targets);
  const saved = await save(deps, input.issueId, record, evidence, {
    at: now,
    type: 'dismissal',
    by: input.accountId,
    detail: copy.decisions.dismissAudit(r, latest.v, reason),
  });
  return { record: saved, outcome: 'done', roles: r };
}

export async function undoNotMaterial(
  deps: TrackingDeps,
  input: { issueId: string; accountId: AccountId },
): Promise<{ record: IssueRecord; outcome: DecisionOutcome }> {
  const record = await currentRecord(deps, input.issueId);
  const target = undoableDismissal(record, input.accountId);
  if (!target) return { record, outcome: 'nothing-to-do' };
  const ids = new Set(target.evidence.map((e) => e.id));
  const evidence = record.evidence.map((e) => (ids.has(e.id) ? undoDismissal(e) : e));
  const saved = await save(deps, input.issueId, record, evidence, {
    at: deps.now(),
    type: 'undo',
    by: input.accountId,
    detail: copy.decisions.undoDismissAudit(roles(target.evidence)),
  });
  return { record: saved, outcome: 'done' };
}

export async function undoReapproval(
  deps: TrackingDeps,
  input: { issueId: string; accountId: AccountId },
): Promise<{ record: IssueRecord; outcome: DecisionOutcome }> {
  const record = await currentRecord(deps, input.issueId);
  const target = undoableReapproval(record, input.accountId);
  if (!target) return { record, outcome: 'nothing-to-do' };
  const saved = await save(deps, input.issueId, record, undoEvidence(record.evidence, target.id), {
    at: deps.now(),
    type: 'undo',
    by: input.accountId,
    detail: copy.decisions.undoReapproveAudit(roleLabel(target.kind), target.version),
  });
  return { record: saved, outcome: 'done' };
}
