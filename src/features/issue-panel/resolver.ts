/**
 * Backend for the issue panel. Runs as the viewing user (asUser). On open it records issues
 * seen for the first time and catches up missed edits (T-0207), then returns the panel status.
 */
import Resolver from '@forge/resolver';
import { openIssue, type PanelStatus } from '../../operations/open-issue';
import { productionDeps } from '../../operations/production-deps';

export type PanelResponse = { ok: true; status: PanelStatus } | { ok: false };

/** The issue id Jira passes to an issue panel. */
export function issueIdFrom(context: unknown): string | undefined {
  const id = (context as { extension?: { issue?: { id?: string | number } } } | undefined)
    ?.extension?.issue?.id;
  return id === undefined ? undefined : String(id);
}

const resolver = new Resolver();

resolver.define('getPanel', async ({ context }): Promise<PanelResponse> => {
  const issueId = issueIdFrom(context);
  if (!issueId) return { ok: false };
  try {
    return { ok: true, status: await openIssue(productionDeps('user'), issueId) };
  } catch (err) {
    console.error(`ChangeGuard panel: could not load issue ${issueId}`, err);
    return { ok: false };
  }
});

export const panelResolver = resolver.getDefinitions();
