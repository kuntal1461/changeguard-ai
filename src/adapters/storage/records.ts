/**
 * Issue records in storage under `issue:{projectKey}:{issueId}`.
 * Every save applies the caps (20 versions, 50 code events, 50 audit entries,
 * 10 echoes, 100 files per PR) and refuses a value over the store's size limit.
 */
import { applyCaps, type RecordCaps } from '../../core/record';
import type { IssueRecord } from '../../core/types';
import { CAPS } from '../../shared/config/defaults';
import type { KeyValueStore } from './kv';

/** Forge storage per-value limit (240 KiB). Check the Forge storage limits page if it changes. */
export const MAX_VALUE_BYTES = 240 * 1024;

export class RecordTooLargeError extends Error {
  constructor(
    readonly key: string,
    readonly bytes: number,
  ) {
    super(`Record ${key} is ${bytes} bytes after capping; the limit is ${MAX_VALUE_BYTES}.`);
    this.name = 'RecordTooLargeError';
  }
}

export const recordKey = (projectKey: string, issueId: string) => `issue:${projectKey}:${issueId}`;

export interface RecordStore {
  load(projectKey: string, issueId: string): Promise<IssueRecord | undefined>;
  /** Caps, size-checks and stores the record; returns what was stored. */
  save(record: IssueRecord): Promise<IssueRecord>;
  remove(projectKey: string, issueId: string): Promise<void>;
}

export function createRecordStore(kv: KeyValueStore, caps: RecordCaps = CAPS): RecordStore {
  return {
    load: (projectKey, issueId) => kv.get<IssueRecord>(recordKey(projectKey, issueId)),
    async save(record) {
      const key = recordKey(record.projectKey, record.issueId);
      const capped = applyCaps(record, caps);
      const bytes = new TextEncoder().encode(JSON.stringify(capped)).length;
      if (bytes >= MAX_VALUE_BYTES) throw new RecordTooLargeError(key, bytes);
      await kv.set(key, capped);
      return capped;
    },
    remove: (projectKey, issueId) => kv.delete(recordKey(projectKey, issueId)),
  };
}
