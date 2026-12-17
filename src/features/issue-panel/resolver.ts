/**
 * Backend for the issue panel. Runs as the viewing user (asUser). On open it records issues
 * seen for the first time and catches up missed edits (T-0207), hides linked issues the user
 * cannot see, and returns what the panel shows (T-0801). Actions: sign off / re-approve
 * (T-0503), save the reason for a change and notify approvers after confirming (T-0805).
 * The acting user always comes from the resolver context, never from the payload.
 */
import Resolver from '@forge/resolver';
import { getChangeImpact } from '../../operations/get-change-impact';
import { notifyApprovers } from '../../operations/notify-approvers';
import { notifyDeps, panelDeps } from '../../operations/production-deps';
import { saveChangeReason } from '../../operations/save-change-reason';
import { isSignOffRole, signOffVersion } from '../../operations/sign-off-version';
import { roleLabel } from '../../core/summary/property-summary';
import { copy } from '../../shared/copy';
import { panelView, type PanelView } from './view-model';

export type PanelResponse = { ok: true; view: PanelView } | { ok: false };

/** Result of a panel action: the refreshed panel plus a short message. */
export type ActionResponse =
  | { ok: true; view: PanelView; message: string; tone: 'success' | 'information' }
  | { ok: false; message: string };

/** The issue id Jira passes to an issue panel. */
export function issueIdFrom(context: unknown): string | undefined {
  const id = (context as { extension?: { issue?: { id?: string | number } } } | undefined)
    ?.extension?.issue?.id;
  return id === undefined ? undefined : String(id);
}

/** The signed-in user. */
export function accountIdFrom(context: unknown): string | undefined {
  const id = (context as { accountId?: unknown } | undefined)?.accountId;
  return typeof id === 'string' && id ? id : undefined;
}

/** getPanelState for the issue in the panel's context. */
export async function getPanelState(issueId: string, viewer?: string): Promise<PanelResponse> {
  try {
    const { record, hidden } = await getChangeImpact(panelDeps(), issueId);
    return { ok: true, view: panelView(record, hidden, viewer) };
  } catch (err) {
    console.error(`ChangeGuard panel: could not load issue ${issueId}`, err);
    return { ok: false };
  }
}

/** Run an action, then return the refreshed panel with its message. */
async function act(
  issueId: string,
  viewer: string,
  failed: string,
  run: () => Promise<{ message: string; tone: 'success' | 'information' }>,
): Promise<ActionResponse> {
  try {
    const { message, tone } = await run();
    const state = await getPanelState(issueId, viewer);
    return state.ok ? { ok: true, view: state.view, message, tone } : { ok: false, message };
  } catch (err) {
    console.error(`ChangeGuard panel: action failed on issue ${issueId}`, err);
    return { ok: false, message: failed };
  }
}

const resolver = new Resolver();

resolver.define('getPanelState', async ({ context }): Promise<PanelResponse> => {
  const issueId = issueIdFrom(context);
  return issueId ? getPanelState(issueId, accountIdFrom(context)) : { ok: false };
});

resolver.define('signOffVersion', async ({ context, payload }): Promise<ActionResponse> => {
  const issueId = issueIdFrom(context);
  const accountId = accountIdFrom(context);
  const role = (payload as { role?: unknown } | undefined)?.role;
  if (!issueId || !accountId || !isSignOffRole(role))
    return { ok: false, message: copy.signOff.failed };
  return act(issueId, accountId, copy.signOff.failed, async () => {
    const { record, outcome } = await signOffVersion(panelDeps(), { issueId, accountId, role });
    const v = record.versions[record.versions.length - 1]?.v ?? 0;
    return outcome === 'recorded'
      ? { message: copy.signOff.recorded(roleLabel(role), v), tone: 'success' }
      : { message: copy.signOff.already, tone: 'information' };
  });
});

resolver.define('saveChangeReason', async ({ context, payload }): Promise<ActionResponse> => {
  const issueId = issueIdFrom(context);
  const accountId = accountIdFrom(context);
  const { version, reason } = (payload ?? {}) as { version?: unknown; reason?: unknown };
  if (!issueId || !accountId || typeof version !== 'number' || typeof reason !== 'string')
    return { ok: false, message: copy.nudge.reasonFailed };
  return act(issueId, accountId, copy.nudge.reasonFailed, async () => {
    await saveChangeReason(panelDeps(), { issueId, accountId, version, reason });
    return { message: copy.nudge.reasonSaved, tone: 'success' };
  });
});

/** Called only after the user confirmed in the panel: it writes a Jira comment. */
resolver.define('notifyApprovers', async ({ context }): Promise<ActionResponse> => {
  const issueId = issueIdFrom(context);
  const accountId = accountIdFrom(context);
  if (!issueId || !accountId) return { ok: false, message: copy.nudge.notifyFailed };
  return act(issueId, accountId, copy.nudge.notifyFailed, async () => {
    const { outcome } = await notifyApprovers(notifyDeps(), { issueId, accountId });
    if (outcome === 'notified') return { message: copy.nudge.notified, tone: 'success' };
    return {
      message:
        outcome === 'already-notified' ? copy.nudge.alreadyNotified : copy.nudge.nothingToNotify,
      tone: 'information',
    };
  });
});

export const panelResolver = resolver.getDefinitions();
