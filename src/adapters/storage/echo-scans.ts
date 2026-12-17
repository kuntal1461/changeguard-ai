/**
 * Echo scans per issue (key `echoscan:{issueId}`): which version + removed values were last
 * queued or searched, so echo search runs once per version, not on every trigger (T-0703).
 */
import type { IsoTime } from '../../core/types';
import type { KeyValueStore } from './kv';

export interface EchoScanMark {
  /** `echoSignature(version, values)`, e.g. "v3:1,00,000". */
  signature: string;
  state: 'queued' | 'done';
  at: IsoTime;
}

const keyFor = (issueId: string) => `echoscan:${issueId}`;

export interface EchoScanLog {
  get(issueId: string): Promise<EchoScanMark | undefined>;
  set(issueId: string, mark: EchoScanMark): Promise<void>;
}

export function createEchoScanLog(kv: KeyValueStore): EchoScanLog {
  return {
    get: (issueId) => kv.get<EchoScanMark>(keyFor(issueId)),
    set: (issueId, mark) => kv.set(keyFor(issueId), mark),
  };
}
