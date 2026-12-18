/**
 * Teamwork Graph publishing state (T-1502).
 *
 * - `graph-connection`: the connector connection id Atlassian sent when an admin connected
 *   ChangeGuard (Connected apps > ChangeGuard > Connections). Absent = do not publish.
 * - `graph-published:{issueId}`: one entry per finding in the graph, holding the fingerprint
 *   last written (idempotency) and what the hourly sweep needs to revisit it. No text, no readers.
 */
import type { IsoTime } from '../../core/types';
import type { KeyLister, KeyValueStore } from './kv';

const CONNECTION_KEY = 'graph-connection';
const PREFIX = 'graph-published:';

export interface PublishedEntry {
  issueKey: string;
  projectKey: string;
  fingerprint: string;
  /** First write (the object's createdAt). */
  firstAt: IsoTime;
  at: IsoTime;
  /** Last updateSequenceNumber sent; the next write must be greater. */
  sequence: number;
}

export interface GraphPublishStore {
  connection(): Promise<string | undefined>;
  setConnection(connectionId: string | undefined): Promise<void>;
  get(issueId: string): Promise<PublishedEntry | undefined>;
  set(issueId: string, entry: PublishedEntry): Promise<void>;
  remove(issueId: string): Promise<void>;
  /** Issue ids with a published finding (one page, up to `limit`). */
  list(limit: number): Promise<string[]>;
}

export function createGraphPublishStore(kv: KeyValueStore, lister: KeyLister): GraphPublishStore {
  return {
    async connection() {
      return (await kv.get<{ connectionId?: string }>(CONNECTION_KEY))?.connectionId;
    },
    async setConnection(connectionId) {
      if (connectionId) await kv.set(CONNECTION_KEY, { connectionId });
      else await kv.delete(CONNECTION_KEY);
    },
    get: (issueId) => kv.get<PublishedEntry>(`${PREFIX}${issueId}`),
    set: (issueId, entry) => kv.set(`${PREFIX}${issueId}`, entry),
    remove: (issueId) => kv.delete(`${PREFIX}${issueId}`),
    async list(limit) {
      return (await lister(PREFIX, limit)).map((k) => k.slice(PREFIX.length));
    },
  };
}
