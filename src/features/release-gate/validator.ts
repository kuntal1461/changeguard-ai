/**
 * `jira:workflowValidator` release gate (T-1104, FR-25). Jira calls this function during a
 * transition with `{ issue: { id, key }, transition: { from?, to: { id } }, ... }` and expects
 * `{ result, errorMessage? }`. It reads stored state only (operations/check-release-gate.ts)
 * and acts as the app: there is no user session in a validator.
 */
import { checkReleaseGate, type GateDecision } from '../../operations/check-release-gate';
import { releaseGateDeps } from '../../operations/production-deps';

interface ValidatorArgs {
  issue?: { id?: string | number; key?: string };
  transition?: { to?: { id?: string | number } };
}

export function gateInput(args: unknown) {
  const a = (args ?? {}) as ValidatorArgs;
  const id = a.issue?.id;
  const to = a.transition?.to?.id;
  return {
    issueId: id === undefined ? '' : String(id),
    issueKey: a.issue?.key ?? '',
    ...(to === undefined ? {} : { toStatusId: String(to) }),
  };
}

export async function releaseGate(args: unknown): Promise<GateDecision> {
  return checkReleaseGate(releaseGateDeps(), gateInput(args));
}
