/**
 * Retest tasks already created per issue (key `remediation:{issueId}`), keyed by requirement
 * version + code state, so "Create retest tasks" creates each task once however often it runs.
 */
import type { KeyValueStore } from './kv';

const KEEP = 20;
const keyFor = (issueId: string) => `remediation:${issueId}`;

/** Drift key ("v3|a1b2c3,…") → test key → created task key. */
type Log = Record<string, Record<string, string>>;

export interface RemediationLog {
  /** Test key → task key created for this drift. */
  created(issueId: string, driftKey: string): Promise<Record<string, string>>;
  remember(issueId: string, driftKey: string, testKey: string, taskKey: string): Promise<void>;
}

export function createRemediationLog(kv: KeyValueStore): RemediationLog {
  return {
    async created(issueId, driftKey) {
      return ((await kv.get<Log>(keyFor(issueId))) ?? {})[driftKey] ?? {};
    },
    async remember(issueId, driftKey, testKey, taskKey) {
      const log = (await kv.get<Log>(keyFor(issueId))) ?? {};
      const { [driftKey]: current, ...rest } = log;
      // Re-insert the drift key last, then keep only the newest KEEP drift keys.
      const next: Log = { ...rest, [driftKey]: { ...(current ?? {}), [testKey]: taskKey } };
      const keys = Object.keys(next).slice(-KEEP);
      await kv.set(keyFor(issueId), Object.fromEntries(keys.map((k) => [k, next[k]!])));
    },
  };
}
