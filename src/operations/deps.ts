/** What operations need from the outside world. Features build the real ones; tests use fakes. */
import type { JiraCommentsPort } from '../adapters/jira/comments';
import type { JiraIssuesPort } from '../adapters/jira/issues';
import type { ConfigStore } from '../adapters/storage/config';
import type { NotificationLog } from '../adapters/storage/notifications';
import type { RecordStore } from '../adapters/storage/records';
import type { IsoTime } from '../core/types';
import type { DesignDeps } from './sync-design-docs';

export interface TrackingDeps {
  jira: JiraIssuesPort;
  records: RecordStore;
  config: ConfigStore;
  now(): IsoTime;
  newId(): string;
  log?(message: string): void;
  /**
   * Severity policy comment (FR-21, T-0903). Only the background paths (issue trigger, code
   * webhook) set it, acting as the app; panel and agent paths leave it out.
   */
  autoNotify?: { comments: JiraCommentsPort; notifications: NotificationLog };
  /** Design docs (T-1201). Left out in tests that do not need them: no design tracking. */
  design?: DesignDeps;
}
