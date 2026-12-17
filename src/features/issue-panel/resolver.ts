/**
 * Backend for the issue panel. Runs as the viewing user (asUser). On open it records issues
 * seen for the first time and catches up missed edits (T-0207), hides linked issues the user
 * cannot see, and returns what the panel shows (T-0801).
 */
import Resolver from '@forge/resolver';
import { getChangeImpact } from '../../operations/get-change-impact';
import { panelDeps } from '../../operations/production-deps';
import { panelView, type PanelView } from './view-model';

export type PanelResponse = { ok: true; view: PanelView } | { ok: false };

/** The issue id Jira passes to an issue panel. */
export function issueIdFrom(context: unknown): string | undefined {
  const id = (context as { extension?: { issue?: { id?: string | number } } } | undefined)
    ?.extension?.issue?.id;
  return id === undefined ? undefined : String(id);
}

/** getPanelState for the issue in the panel's context. */
export async function getPanelState(issueId: string): Promise<PanelResponse> {
  try {
    const { record, hidden } = await getChangeImpact(panelDeps(), issueId);
    return { ok: true, view: panelView(record, hidden) };
  } catch (err) {
    console.error(`ChangeGuard panel: could not load issue ${issueId}`, err);
    return { ok: false };
  }
}

const resolver = new Resolver();

resolver.define('getPanelState', async ({ context }): Promise<PanelResponse> => {
  const issueId = issueIdFrom(context);
  return issueId ? getPanelState(issueId) : { ok: false };
});

export const panelResolver = resolver.getDefinitions();
