/** In-memory KeyValueStore for tests. Values are deep-copied, like a real store. */
import type { KeyLister, KeyValueStore } from './kv';

export class MemoryStore implements KeyValueStore {
  private readonly data = new Map<string, string>();

  async get<T>(key: string): Promise<T | undefined> {
    const raw = this.data.get(key);
    return raw === undefined ? undefined : (JSON.parse(raw) as T);
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.data.set(key, JSON.stringify(value));
  }

  async delete(key: string): Promise<void> {
    this.data.delete(key);
  }

  keys(): string[] {
    return [...this.data.keys()].sort();
  }

  /** Prefix listing, like the Forge KVS key query. */
  readonly lister: KeyLister = async (prefix, limit) =>
    this.keys()
      .filter((k) => k.startsWith(prefix))
      .slice(0, limit);
}
