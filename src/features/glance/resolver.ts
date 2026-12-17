/**
 * Backend for the issue sidebar glance (T-0902). Runs as the viewing user (asUser) and only
 * reads the stored record; the panel does any catch-up.
 */
import Resolver from '@forge/resolver';
import { getStoredRecord } from '../../operations/get-stored-record';
import { productionDeps } from '../../operations/production-deps';
import { glanceView, type GlanceView } from './view-model';

export type GlanceResponse = { ok: true; view: GlanceView } | { ok: false };

/** The issue id Jira passes to an issue context module. */
export function issueIdFrom(context: unknown): string | undefined {
  const id = (context as { extension?: { issue?: { id?: string | number } } } | undefined)
    ?.extension?.issue?.id;
  return id === undefined ? undefined : String(id);
}

export async function getGlance(issueId: string): Promise<GlanceResponse> {
  try {
    return { ok: true, view: glanceView(await getStoredRecord(productionDeps('user'), issueId)) };
  } catch (err) {
    console.error(`ChangeGuard glance: could not load issue ${issueId}`, err);
    return { ok: false };
  }
}

const resolver = new Resolver();

resolver.define('getGlance', async ({ context }): Promise<GlanceResponse> => {
  const issueId = issueIdFrom(context);
  return issueId ? getGlance(issueId) : { ok: false };
});

export const glanceResolver = resolver.getDefinitions();
