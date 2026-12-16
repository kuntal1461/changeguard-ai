/** What operations need from the outside world. Features build the real ones; tests use fakes. */
import type { JiraIssuesPort } from '../adapters/jira/issues';
import type { ConfigStore } from '../adapters/storage/config';
import type { RecordStore } from '../adapters/storage/records';
import type { IsoTime } from '../core/types';

export interface TrackingDeps {
  jira: JiraIssuesPort;
  records: RecordStore;
  config: ConfigStore;
  now(): IsoTime;
  newId(): string;
  log?(message: string): void;
}
