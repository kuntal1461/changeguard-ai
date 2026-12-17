/**
 * Retest tasks already created per issue (key `remediation:{issueId}`): for each requirement
 * version + code state, test key → created task key. "Create retest tasks" reads it so a second
 * click creates nothing, and a retry after a partial failure creates only the missing tasks.
 * Keeps the last 20 version + code states.
 */
import type { KeyValueStore } from './kv';

const KEEP = 20;
const keyFor = (issueId: string) => `remediation:${issueId}`;

/** One entry per version + code state, oldest first. */
type Stored = Array<{ key: string; tasks: Record<string, string> }>;

export interface RemediationLog {
  /** Test key → task key created for this version + code state. */
  created(issueId: string, key: string): Promise<Record<string, string>>;
  remember(issueId: string, key: string, testKey: string, taskKey: string): Promise<void>;
}

export function createRemediationLog(kv: KeyValueStore): RemediationLog {
  return {
    async created(issueId, key) {
      const all = (await kv.get<Stored>(keyFor(issueId))) ?? [];
      return { ...all.find((e) => e.key === key)?.tasks };
    },
    async remember(issueId, key, testKey, taskKey) {
      const all = (await kv.get<Stored>(keyFor(issueId))) ?? [];
      const entry = all.find((e) => e.key === key);
      const next = entry
        ? all.map((e) => (e.key === key ? { key, tasks: { ...e.tasks, [testKey]: taskKey } } : e))
        : [...all, { key, tasks: { [testKey]: taskKey } }];
      await kv.set(keyFor(issueId), next.slice(-KEEP));
    },
  };
}
