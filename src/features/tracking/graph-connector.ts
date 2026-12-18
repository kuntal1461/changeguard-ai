/**
 * Teamwork Graph connector entry points (T-1502), both as the app:
 *
 * - `graphConnectionChange`: the connector's `onConnectionChange` function. Atlassian calls it
 *   when an org admin connects, edits or disconnects ChangeGuard (Connected apps > ChangeGuard >
 *   Connections). Atlassian deletes the published data itself on disconnect.
 * - `graphPublishSweep`: hourly scheduled trigger that revisits every published finding
 *   (readers, resolved sign-offs, deleted issues).
 *
 * Both are no-ops when GRAPH_PUBLISH is off, and never throw.
 */
import { connectionChanged, reconcileFindings } from '../../operations/publish-finding';
import { graphPublishDeps } from '../../operations/production-deps';
import { GRAPH_PUBLISH } from '../../shared/config/defaults';

interface ConnectionChangeEvent {
  action?: unknown;
  connectionId?: unknown;
  body?: { action?: unknown; connectionId?: unknown };
}

/** The docs show the fields both at the top level and under `body`. Exported for tests. */
export function connectionChangeOf(event: unknown): { action?: string; connectionId?: string } {
  const e = (event ?? {}) as ConnectionChangeEvent;
  const src = e.body && typeof e.body === 'object' ? e.body : e;
  return {
    ...(typeof src.action === 'string' ? { action: src.action } : {}),
    ...(typeof src.connectionId === 'string' && src.connectionId
      ? { connectionId: src.connectionId }
      : {}),
  };
}

export async function graphConnectionChange(
  event: unknown,
): Promise<{ success: boolean; message?: string }> {
  if (!GRAPH_PUBLISH) return { success: true, message: 'Publishing is switched off' };
  const change = connectionChangeOf(event);
  try {
    await connectionChanged(graphPublishDeps(), change);
    return { success: true, message: `Connection ${change.action ?? 'change'} handled` };
  } catch (err) {
    console.error('ChangeGuard: Teamwork Graph connection change failed', err);
    return { success: false, message: 'Connection change failed' };
  }
}

export async function graphPublishSweep(): Promise<void> {
  if (!GRAPH_PUBLISH) return;
  const result = await reconcileFindings(graphPublishDeps());
  if (result.checked) console.log('ChangeGuard: Teamwork Graph sweep', result);
}
