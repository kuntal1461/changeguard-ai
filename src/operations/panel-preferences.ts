/**
 * The viewer's panel preferences (T-0806, T-0807): the view they picked and whether the
 * first-run tour is done. Always for the account id from the resolver context, never the payload.
 */
import type { PanelPrefsStore } from '../adapters/storage/panel-prefs';
import type { IsoTime } from '../core/types';

/** Who the panel opens for: QA, product owner, developer or release manager. */
export const VIEWER_ROLES = ['qa', 'product', 'dev', 'release'] as const;
export type ViewerRole = (typeof VIEWER_ROLES)[number];

export const isViewerRole = (value: unknown): value is ViewerRole =>
  typeof value === 'string' && (VIEWER_ROLES as readonly string[]).includes(value);

export interface ViewerPrefs {
  role?: ViewerRole;
  tourDone: boolean;
}

export interface PrefsDeps {
  prefs: PanelPrefsStore;
  now(): IsoTime;
}

export async function getViewerPrefs(deps: PrefsDeps, accountId: string): Promise<ViewerPrefs> {
  const stored = await deps.prefs.get(accountId);
  return {
    ...(isViewerRole(stored.role) ? { role: stored.role } : {}),
    tourDone: Boolean(stored.tourDoneAt),
  };
}

/** Pick a view, or `null` to go back to the one worked out from the user's own activity. */
export async function chooseViewerRole(
  deps: PrefsDeps,
  accountId: string,
  role: ViewerRole | null,
): Promise<void> {
  const next = { ...(await deps.prefs.get(accountId)) };
  if (role) next.role = role;
  else delete next.role;
  await deps.prefs.set(accountId, next);
}

/** Finish or skip the tour (`done = true`), or ask to see it again (`done = false`). */
export async function setTourDone(
  deps: PrefsDeps,
  accountId: string,
  done: boolean,
): Promise<void> {
  const next = { ...(await deps.prefs.get(accountId)) };
  if (done) next.tourDoneAt = deps.now();
  else delete next.tourDoneAt;
  await deps.prefs.set(accountId, next);
}
