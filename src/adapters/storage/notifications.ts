/**
 * Notifications already sent per issue (key `notified:{issueId}`), so "Notify QA" writes one
 * comment per requirement version + code state, however often it is clicked.
 */
import type { KeyValueStore } from './kv';

const KEEP = 20;
const keyFor = (issueId: string) => `notified:${issueId}`;

export interface NotificationLog {
  sent(issueId: string, key: string): Promise<boolean>;
  remember(issueId: string, key: string): Promise<void>;
}

export function createNotificationLog(kv: KeyValueStore): NotificationLog {
  return {
    async sent(issueId, key) {
      return ((await kv.get<string[]>(keyFor(issueId))) ?? []).includes(key);
    },
    async remember(issueId, key) {
      const keys = (await kv.get<string[]>(keyFor(issueId))) ?? [];
      if (!keys.includes(key)) await kv.set(keyFor(issueId), [...keys, key].slice(-KEEP));
    },
  };
}
