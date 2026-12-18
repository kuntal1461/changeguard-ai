/**
 * Publish ChangeGuard findings into Teamwork Graph (T-1502, FR-32) through the `graph:connector`
 * module. Background paths only (issue trigger, code webhook, echo worker, hourly sweep), as the
 * app; the panel and Rovo never write to the graph.
 *
 * Access model: a finding says no more than the issue panel shows anyone who can open the issue
 * (roles, band, kind of change; core/summary/graph-finding.ts), and the graph object lists exactly
 * the accounts Jira says can browse the issue. Fail closed: when Jira cannot say, says nobody, or
 * names more than the graph accepts (500), the finding is withdrawn or not published. The hourly
 * sweep re-reads the readers of every published finding, so a lost permission is reflected
 * within the hour. Atlassian removes everything when an admin disconnects the connector.
 *
 * Idempotent per issue + version + code state (+ readers and connection): an unchanged
 * fingerprint writes nothing. Every failure is logged and swallowed; publishing never fails the
 * caller.
 */
import type { IssueAudiencePort } from '../adapters/jira/audience';
import type { GraphPublishStore } from '../adapters/storage/graph-publish';
import type { RecordStore } from '../adapters/storage/records';
import type { GraphConnectorPort } from '../adapters/teamwork-graph/connector';
import {
  findingFingerprint,
  graphFinding,
  MAX_FINDING_READERS,
} from '../core/summary/graph-finding';
import type { IsoTime, IssueRecord } from '../core/types';
import { copy } from '../shared/copy';

/** Most findings held at once, so one sweep run can revisit every one of them. */
export const MAX_PUBLISHED = 200;

export interface PublishDeps {
  connector: GraphConnectorPort;
  /** Must act as the app. */
  audience: IssueAudiencePort;
  store: GraphPublishStore;
  now(): IsoTime;
  log?(message: string): void;
}

export type PublishOutcome =
  'published' | 'unchanged' | 'removed' | 'skipped' | 'not-connected' | 'failed';

export const findingId = (issueId: string) => `changeguard-finding-${issueId}`;

const why = (err: unknown) => (err instanceof Error ? err.message : String(err));

async function withdraw(
  deps: PublishDeps,
  connectionId: string,
  issueId: string,
): Promise<'removed'> {
  await deps.connector.remove(connectionId, [findingId(issueId)]);
  await deps.store.remove(issueId);
  return 'removed';
}

export async function publishFinding(
  deps: PublishDeps,
  record: IssueRecord,
): Promise<PublishOutcome> {
  try {
    const connectionId = await deps.store.connection();
    if (!connectionId) return 'not-connected';
    const prior = await deps.store.get(record.issueId);
    const finding = graphFinding(record);
    if (!finding) return prior ? await withdraw(deps, connectionId, record.issueId) : 'skipped';

    let readers: string[];
    try {
      readers = [...new Set(await deps.audience.readers(record.issueKey))].sort();
    } catch (err) {
      deps.log?.(`ChangeGuard ${record.issueKey}: graph readers unknown (${why(err)})`);
      return prior ? await withdraw(deps, connectionId, record.issueId) : 'failed';
    }
    if (readers.length === 0 || readers.length > MAX_FINDING_READERS) {
      deps.log?.(
        `ChangeGuard ${record.issueKey}: graph finding not published (${readers.length} readers)`,
      );
      return prior ? await withdraw(deps, connectionId, record.issueId) : 'skipped';
    }

    const fingerprint = findingFingerprint(finding, readers, connectionId);
    if (prior?.fingerprint === fingerprint) return 'unchanged';
    if (!prior && (await deps.store.list(MAX_PUBLISHED)).length >= MAX_PUBLISHED) {
      deps.log?.(`ChangeGuard ${record.issueKey}: graph finding not published (limit reached)`);
      return 'skipped';
    }

    const now = deps.now();
    const sequence = Math.max(Date.parse(now) || 0, (prior?.sequence ?? 0) + 1);
    const firstAt = prior?.firstAt ?? now;
    const causes = finding.causes.map((c) => copy.graphFinding.cause[c]);
    await deps.connector.upsert(connectionId, {
      id: findingId(record.issueId),
      issueId: record.issueId,
      title: copy.graphFinding.title(finding.issueKey, finding.roles, finding.state),
      text: copy.graphFinding.text(
        finding.issueKey,
        finding.roles,
        finding.state,
        causes,
        finding.score,
        finding.band,
      ),
      url: `${await deps.audience.siteUrl()}/browse/${finding.issueKey}`,
      createdAt: firstAt,
      updatedAt: now,
      sequence,
      readers,
    });
    await deps.store.set(record.issueId, {
      issueKey: record.issueKey,
      projectKey: record.projectKey,
      fingerprint,
      firstAt,
      at: now,
      sequence,
    });
    return 'published';
  } catch (err) {
    deps.log?.(`ChangeGuard ${record.issueKey}: graph finding not published (${why(err)})`);
    return 'failed';
  }
}

export interface SweepResult {
  checked: number;
  published: number;
  removed: number;
  unchanged: number;
  failed: number;
}

/**
 * Hourly sweep: revisit every published finding from stored state, so lost access, resolved
 * sign-offs and deleted issues leave the graph even without a new issue event.
 */
export async function reconcileFindings(
  deps: PublishDeps & { records: RecordStore },
): Promise<SweepResult> {
  const out: SweepResult = { checked: 0, published: 0, removed: 0, unchanged: 0, failed: 0 };
  try {
    const connectionId = await deps.store.connection();
    if (!connectionId) return out;
    // More than the cap: concurrent publishes can pass it, and those must be swept too.
    for (const issueId of await deps.store.list(MAX_PUBLISHED * 2)) {
      out.checked++;
      try {
        const entry = await deps.store.get(issueId);
        if (!entry) continue;
        const record = await deps.records.load(entry.projectKey, issueId);
        const result = record
          ? await publishFinding(deps, record)
          : await withdraw(deps, connectionId, issueId);
        if (result === 'published') out.published++;
        else if (result === 'removed') out.removed++;
        else if (result === 'unchanged') out.unchanged++;
        else if (result === 'failed') out.failed++;
      } catch (err) {
        out.failed++;
        deps.log?.(`ChangeGuard: graph sweep failed for ${issueId} (${why(err)})`);
      }
    }
  } catch (err) {
    deps.log?.(`ChangeGuard: graph sweep failed (${why(err)})`);
  }
  return out;
}

/** Delete the published objects of an old connection id (best effort; logged on failure). */
async function removeAll(
  connector: PublishDeps['connector'],
  connectionId: string,
  store: GraphPublishStore,
  log?: (message: string) => void,
): Promise<void> {
  try {
    const ids = await store.list(MAX_PUBLISHED * 2);
    if (ids.length) await connector.remove(connectionId, ids.map(findingId));
  } catch (err) {
    log?.(`ChangeGuard: old Teamwork Graph objects not removed (${why(err)})`);
  }
}

/** Forget every published entry (the graph side is removed by Atlassian or the new connection). */
async function forgetAll(store: GraphPublishStore): Promise<void> {
  for (let page = 0; page < 50; page++) {
    const ids = await store.list(100);
    if (ids.length === 0) return;
    await Promise.all(ids.map((id) => store.remove(id)));
  }
}

/** The connector's onConnectionChange: an admin connected, changed or removed ChangeGuard. */
export async function connectionChanged(
  deps: Pick<PublishDeps, 'store' | 'log'> & Partial<Pick<PublishDeps, 'connector'>>,
  change: { action?: string; connectionId?: string },
): Promise<void> {
  const current = await deps.store.connection();
  if (change.action === 'DELETED') {
    await deps.store.setConnection(undefined);
    await forgetAll(deps.store);
    deps.log?.('ChangeGuard: Teamwork Graph connection removed');
    return;
  }
  if ((change.action === 'CREATED' || change.action === 'UPDATED') && change.connectionId) {
    if (current !== change.connectionId) {
      // Objects written under the old id are no longer swept: remove them before forgetting.
      if (current && deps.connector) await removeAll(deps.connector, current, deps.store, deps.log);
      await forgetAll(deps.store);
    }
    await deps.store.setConnection(change.connectionId);
    deps.log?.(`ChangeGuard: Teamwork Graph connection ${change.action.toLowerCase()}`);
  }
}
