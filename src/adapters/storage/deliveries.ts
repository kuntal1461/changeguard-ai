/** Recently handled webhook deliveries, so a retried delivery is not counted twice. */
import type { KeyValueStore } from './kv';

const KEY = 'webhook:deliveries';
const KEEP = 200;

export interface DeliveryLog {
  seen(id: string): Promise<boolean>;
  remember(id: string): Promise<void>;
}

export function createDeliveryLog(kv: KeyValueStore): DeliveryLog {
  return {
    async seen(id) {
      return ((await kv.get<string[]>(KEY)) ?? []).includes(id);
    },
    async remember(id) {
      const ids = (await kv.get<string[]>(KEY)) ?? [];
      if (!ids.includes(id)) await kv.set(KEY, [...ids, id].slice(-KEEP));
    },
  };
}
