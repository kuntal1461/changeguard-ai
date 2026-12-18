/**
 * Release gate override (T-1104, FR-25): a project admin lets one issue past the gate, with a
 * reason, from the project page. Runs as the viewing user: the admin check and the issue read
 * are made as them, the project comes from the Forge context and the account id from the
 * resolver context, never from the payload. The override covers the current story version,
 * sign-offs stale right now and their known material code state, and is written to history.
 */
import type { IssueData, JiraIssuesPort } from '../adapters/jira/issues';
import type { ProjectPermissionsPort } from '../adapters/jira/permissions';
import type { ConfigStore } from '../adapters/storage/config';
import type { GateOverrideStore } from '../adapters/storage/gate-overrides';
import type { RecordStore } from '../adapters/storage/records';
import {
  byRoleOrder,
  gateBlockers,
  gateMaterialShas,
  latestVersion,
  overrideCovers,
} from '../core/gate/release-gate';
import { roleLabel } from '../core/summary/property-summary';
import type { AccountId, IsoTime } from '../core/types';
import { copy } from '../shared/copy';

export const MAX_OVERRIDE_REASON = 500;

export interface OverrideDeps {
  /** Must act as the viewing user (asUser). */
  jira: Pick<JiraIssuesPort, 'getIssue'>;
  /** Must act as the viewing user (asUser). */
  permissions: ProjectPermissionsPort;
  config: Pick<ConfigStore, 'getProject'>;
  records: Pick<RecordStore, 'load' | 'save'>;
  overrides: GateOverrideStore;
  now(): IsoTime;
}

export interface OverrideInput {
  projectKey: string;
  issueId: string;
  accountId: AccountId;
  reason: unknown;
}

export type OverrideResult =
  | { ok: true; outcome: 'recorded' | 'already' }
  | { ok: false; reason: 'forbidden' | 'gate-off' | 'not-blocked' | 'invalid-reason' };

export async function overrideReleaseGate(
  deps: OverrideDeps,
  input: OverrideInput,
): Promise<OverrideResult> {
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (!reason || reason.length > MAX_OVERRIDE_REASON)
    return { ok: false, reason: 'invalid-reason' };

  const gate = (await deps.config.getProject(input.projectKey)).releaseGate;
  if (!gate.enabled || !gate.allowOverride) return { ok: false, reason: 'gate-off' };
  if (!(await deps.permissions.canAdministerProject(input.projectKey))) {
    return { ok: false, reason: 'forbidden' };
  }

  let issue: IssueData;
  try {
    issue = await deps.jira.getIssue(input.issueId);
  } catch {
    return { ok: false, reason: 'forbidden' };
  }
  if (issue.projectKey !== input.projectKey) return { ok: false, reason: 'forbidden' };

  const record = await deps.records.load(issue.projectKey, issue.id);
  const blockers = gateBlockers(record).sort(byRoleOrder);
  if (!record || !blockers.length) return { ok: false, reason: 'not-blocked' };

  const existing = await deps.overrides.load(issue.projectKey, issue.id);
  if (overrideCovers(existing, record, blockers)) return { ok: true, outcome: 'already' };

  const at = deps.now();
  const version = latestVersion(record);
  await deps.overrides.save(issue.projectKey, issue.id, {
    by: input.accountId,
    at,
    reason,
    version,
    signOffIds: blockers.map((e) => e.id),
    materialShas: gateMaterialShas(record),
  });
  await deps.records.save({
    ...record,
    audit: [
      ...record.audit,
      {
        at,
        type: 'override',
        by: input.accountId,
        detail: copy.gate.overrideAudit(
          [...new Set(blockers.map((e) => roleLabel(e.kind)))],
          version,
          reason,
        ),
      },
    ],
  });
  return { ok: true, outcome: 'recorded' };
}
