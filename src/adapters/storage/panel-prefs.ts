/**
 * Per-user panel preferences under `prefs:{accountId}`: the view the user picked (T-0806) and
 * whether they finished or skipped the first-run tour (T-0807). Read and written only for the
 * signed-in user from the resolver context.
 */
import type { KeyValueStore } from './kv';

export interface PanelPrefs {
  /** The view the user picked; missing = worked out from their sign-offs. */
  role?: string;
  /** When the first-run tour was finished or skipped. */
  tourDoneAt?: string;
}

export interface PanelPrefsStore {
  get(accountId: string): Promise<PanelPrefs>;
  set(accountId: string, prefs: PanelPrefs): Promise<void>;
}

export const prefsKey = (accountId: string) => `prefs:${accountId}`;

export function createPanelPrefsStore(kv: KeyValueStore): PanelPrefsStore {
  return {
    async get(accountId) {
      return (await kv.get<PanelPrefs>(prefsKey(accountId))) ?? {};
    },
    async set(accountId, prefs) {
      await kv.set(prefsKey(accountId), prefs);
    },
  };
}
