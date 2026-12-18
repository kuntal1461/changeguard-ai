/** What operations need from the outside world. Features build the real ones; tests use fakes. */
import type { JiraCommentsPort } from '../adapters/jira/comments';
import type { JiraIssuesPort } from '../adapters/jira/issues';
import type { JiraSearchPort } from '../adapters/jira/search';
import type { CodeConnectionStore } from '../adapters/storage/code-connection';
import type { GraphCheckStore } from '../adapters/storage/graph-checks';
import type { TeamworkGraphPort } from '../adapters/teamwork-graph/client';
import type { ConfigStore } from '../adapters/storage/config';
import type { EchoQueuePort } from '../adapters/queue/echo-queue';
import type { EchoScanLog } from '../adapters/storage/echo-scans';
import type { NotificationLog } from '../adapters/storage/notifications';
import type { RecordStore } from '../adapters/storage/records';
import type { IsoTime } from '../core/types';
import type { DesignDeps } from './sync-design-docs';
import type { PublishDeps } from './publish-finding';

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
  /**
   * Echo search (T-0703). Only the background paths set it: after a material change they queue
   * one search per version + removed values; the panel and agents only read stored echoes.
   */
  echoes?: { queue: EchoQueuePort; scans: EchoScanLog };
  /**
   * Hierarchy propagation (FR-16, T-0506): finds an epic's children (JQL as the app). Only the
   * issue trigger path sets it; without it an epic change marks nothing on its children.
   */
  hierarchy?: { search: JiraSearchPort };
  /**
   * Code connection state (T-1301 to T-1303): the webhook records repository health, unlinked
   * commits and the component-to-code map; re-assessment reads the map for "likely code area".
   * Optional: without it, none of that is recorded or used.
   */
  codeConnection?: CodeConnectionStore;
  /**
   * Stored Teamwork Graph state (T-1206): re-assessment reads the deployments last seen for R17.
   * Storage only, so the triggers and the webhook (as the app) keep R17 without calling the graph.
   */
  graphChecks?: GraphCheckStore;
  /**
   * Teamwork Graph cross-check (T-0408), as the viewing user only: set by the panel and Rovo
   * paths when the site gave a cloud id. Without it (or when the call fails) nothing is merged.
   */
  graph?: { port: TeamworkGraphPort; cloudId: string };
  /** Design docs (T-1201). Left out in tests that do not need them: no design tracking. */
  design?: DesignDeps;
  /**
   * Teamwork Graph publishing (T-1502). Only the background paths set it (as the app, when
   * GRAPH_PUBLISH is on): after each re-assessment the issue's finding is written, updated or
   * withdrawn. Failures are logged only.
   */
  publish?: Omit<PublishDeps, 'now' | 'log'>;
}
