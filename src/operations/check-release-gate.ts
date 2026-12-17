/**
 * The release gate decision (T-1104, FR-25), for the workflow validator. Reads stored state
 * only: the project's settings, the issue's record and any override. The one Jira call (the
 * target status name) is made only when the issue would otherwise be blocked. Runs as the app.
 *
 * Fails open: if storage or Jira cannot answer, the transition goes through and the error is
 * logged. The gate is advice turned into a control (opt-in), and an outage must not freeze
 * releases.
 */
import type { StatusNamesPort } from '../adapters/jira/statuses';
import type { ConfigStore } from '../adapters/storage/config';
import type { GateOverrideStore } from '../adapters/storage/gate-overrides';
import type { RecordStore } from '../adapters/storage/records';
import { blockFacts, byRoleOrder, gateBlockers, overrideCovers } from '../core/gate/release-gate';
import { roleLabel } from '../core/summary/property-summary';
import { copy } from '../shared/copy';

export interface ReleaseGateDeps {
  records: Pick<RecordStore, 'load'>;
  config: Pick<ConfigStore, 'getProject'>;
  overrides: Pick<GateOverrideStore, 'load'>;
  statuses: StatusNamesPort;
  log?(message: string): void;
}

export interface GateInput {
  issueId: string;
  issueKey: string;
  /** Target status id of the transition. */
  toStatusId?: string;
}

export type GateDecision = { result: true } | { result: false; errorMessage: string };

const ALLOW: GateDecision = { result: true };

const projectOf = (issueKey: string) => issueKey.slice(0, Math.max(0, issueKey.lastIndexOf('-')));
const sameStatus = (a: string, b: string) =>
  a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ');

export async function checkReleaseGate(
  deps: ReleaseGateDeps,
  input: GateInput,
): Promise<GateDecision> {
  const projectKey = projectOf(input.issueKey);
  if (!projectKey || !input.issueId) return ALLOW;
  try {
    const config = await deps.config.getProject(projectKey);
    const gate = config.releaseGate;
    if (!gate.enabled) return ALLOW;

    const record = await deps.records.load(projectKey, input.issueId);
    const blockers = gateBlockers(record).sort(byRoleOrder);
    if (!record || !blockers.length) return ALLOW;

    if (gate.allowOverride) {
      const override = await deps.overrides.load(projectKey, input.issueId);
      if (overrideCovers(override, record, blockers)) {
        deps.log?.(`ChangeGuard gate: ${input.issueKey} passes on an override by ${override?.by}`);
        return ALLOW;
      }
    }

    if (!input.toStatusId) return ALLOW;
    const target = await deps.statuses.statusName(input.toStatusId);
    if (!sameStatus(target, gate.targetStatus)) return ALLOW;

    const facts = blockFacts(blockers[0]!, record);
    deps.log?.(`ChangeGuard gate: blocked ${input.issueKey} moving to ${target}`);
    return {
      result: false,
      errorMessage: copy.gate.blocked(
        roleLabel(facts.kind),
        facts.from,
        facts.sha,
        facts.now,
        facts.commitsSince,
        blockers.length - 1,
        gate.allowOverride,
      ),
    };
  } catch (err) {
    deps.log?.(
      `ChangeGuard gate: could not check ${input.issueKey}, letting it through: ${String(err)}`,
    );
    return ALLOW;
  }
}
