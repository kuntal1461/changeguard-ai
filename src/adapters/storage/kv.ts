/** Key-value store port, so storage code is testable with the in-memory fake. */
import { kvs, WhereConditions } from '@forge/kvs';

export interface KeyValueStore {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
}

/** Forge KVS (production). */
export const forgeKvs: KeyValueStore = {
  get: <T>(key: string) => kvs.get<T>(key),
  set: <T>(key: string, value: T) => kvs.set<T>(key, value),
  delete: (key: string) => kvs.delete(key),
};

/** Lists stored keys by prefix (one page). Used where a feature must revisit what it wrote. */
export type KeyLister = (prefix: string, limit: number) => Promise<string[]>;

/** Forge KVS key query (production), 100 keys a page until `limit`. */
export const forgeKeyLister: KeyLister = async (prefix, limit) => {
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    let q = kvs
      .query()
      .where('key', WhereConditions.beginsWith(prefix))
      .limit(Math.min(100, limit - keys.length));
    if (cursor) q = q.cursor(cursor);
    const page = await q.getMany<unknown>();
    keys.push(...page.results.map((r) => r.key));
    cursor = page.nextCursor;
  } while (cursor && keys.length < limit);
  return keys;
};
