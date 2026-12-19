/**
 * Code activity from repository webhooks (T-0405, T-0504, ADR-0002). For every issue key in a
 * push or PR: record the issue if it is new, add the commits as code events (known commits and
 * merge/squash copies of known PRs are skipped), update the PR, record PR sign-offs on open and
 * merge, then re-assess. Runs as the app.
 *
 * Simulated pushes (delivery id starting with DEMO_DELIVERY_PREFIX, T-1602) go through the same
 * path for the issue records, but never count as repository activity (health, unlinked commits,
 * code areas) and never post the automatic severity comment.
 */
import type { CommitFilesPort } from '../adapters/code-hosts/commit-files';
import type { Delivery, ParsedCommit, PushChange } from '../adapters/code-hosts/webhook-payloads';
import { codeHostUrl } from '../adapters/code-hosts/webhook-url';
import type { StoredUnlinked } from '../adapters/storage/code-connection';
import type { DeliveryLog } from '../adapters/storage/deliveries';
import { captureBaseline } from '../core/code/baseline';
import { findIssueKeys, issueKeysFor } from '../core/code/link-matcher';
import { classifyFiles } from '../core/code/paths';
import { shaMatch } from '../core/code/sha';
import { addEvidence } from '../core/evidence/lifecycle';
import type {
  AuditEntry,
  CodeEvent,
  CodeEventType,
  IssueRecord,
  ProjectConfig,
} from '../core/types';
import type { TrackingDeps } from './deps';
import { recordRequirementChange } from './record-requirement-change';
import { refreshIssue } from './refresh-issue';
import { componentsOf, noteActivity, type DeliveryActivity } from './code-connection';
import { ensureSetup, readTrackedIssue } from './setup';
import { DEMO_DELIVERY_PREFIX } from '../shared/config/demo-content';

/** A simulated push from the demo, not a real code host delivery. */
export const isDemoDelivery = (d: { deliveryId?: string }): boolean =>
  Boolean(d.deliveryId?.startsWith(DEMO_DELIVERY_PREFIX));

export interface CodeDeps extends TrackingDeps {
  deliveries: DeliveryLog;
  /** Bitbucket commit file lists (optional: without it, file lists stay unknown = material). */
  commitFiles?: CommitFilesPort;
}

/** At most this many commits per delivery get their files fetched (a push lists at most 5). */
const MAX_FILE_LOOKUPS = 20;

/**
 * Fill in missing file lists: first for the commits that link to tracked issues, then (within
 * the same budget) for unlinked ones, which link suggestions compare by file (T-1302).
 */
async function withFiles(
  deps: CodeDeps,
  repo: string,
  byKey: Map<string, Array<{ change: PushChange; commits: ParsedCommit[] }>>,
  unlinked: Array<{ change: PushChange; commit: ParsedCommit }>,
): Promise<void> {
  if (!deps.commitFiles) return;
  const missing: string[] = [];
  for (const entries of byKey.values())
    for (const e of entries) for (const c of e.commits) if (!c.files) missing.push(c.sha);
  for (const u of unlinked) if (!u.commit.files) missing.push(u.commit.sha);
  const found = new Map<string, string[]>();
  for (const sha of [...new Set(missing)].slice(0, MAX_FILE_LOOKUPS)) {
    try {
      found.set(sha, await deps.commitFiles.filesFor(repo, sha));
    } catch (err) {
      deps.log?.(`ChangeGuard webhook: files for ${sha.slice(0, 7)} unknown (${String(err)})`);
    }
  }
  const fill = (c: ParsedCommit) =>
    c.files || !found.has(c.sha) ? c : { ...c, files: found.get(c.sha)! };
  for (const entries of byKey.values()) for (const e of entries) e.commits = e.commits.map(fill);
  for (const u of unlinked) u.commit = fill(u.commit);
}

export interface CodeOutcome {
  status: 'ignored' | 'duplicate' | 'recorded';
  issues: string[];
}

const iso = (at: string, fallback: string) => {
  const t = Date.parse(at);
  return Number.isNaN(t) ? fallback : new Date(t).toISOString();
};

/** Issue key → what this delivery says about it. */
function keysForPush(changes: readonly PushChange[], projects: readonly string[]) {
  const byKey = new Map<string, Array<{ change: PushChange; commits: ParsedCommit[] }>>();
  for (const change of changes) {
    // A push that creates a branch also lists older commits of the parent branch, so the
    // branch name links commits only on later pushes; unnamed ones become link suggestions.
    const branchKeys = change.createdBranch
      ? []
      : findIssueKeys(change.branch, projects, { anyCase: true });
    for (const commit of change.commits) {
      const keys = new Set([...branchKeys, ...findIssueKeys(commit.message, projects)]);
      for (const key of keys) {
        const list = byKey.get(key) ?? [];
        let entry = list.find((e) => e.change === change);
        if (!entry) list.push((entry = { change, commits: [] }));
        entry.commits.push(commit);
        byKey.set(key, list);
      }
    }
  }
  return byKey;
}

export function applyPush(
  record: IssueRecord,
  items: Array<{ change: PushChange; commits: ParsedCommit[] }>,
  project: ProjectConfig,
  now: string,
): { record: IssueRecord; audit: AuditEntry[] } {
  const events = [...record.code.events];
  const audit: AuditEntry[] = [];
  const knownPrs = new Set(record.code.prs.map((p) => p.id));
  for (const { change, commits } of items) {
    if (change.truncated)
      audit.push({
        at: now,
        type: 'code',
        detail: `A push to ${change.branch} listed only some of its commits; ChangeGuard counts what it was sent`,
      });
    for (const c of commits) {
      if (c.mergeOfPr !== undefined && knownPrs.has(c.mergeOfPr)) continue; // the PR's merged event covers it
      if (events.some((e) => shaMatch(e.sha, c.sha))) continue;
      const files = classifyFiles(c.files, project.minorPaths, project.highRiskPaths);
      events.push({
        at: iso(c.at, now),
        type: 'push',
        sha: c.sha,
        ...(c.author ? { author: c.author } : {}),
        message: c.message.split('\n')[0] ?? '',
        branch: change.branch,
        ...(c.files ? { files: c.files } : {}),
        class: files.class,
        highRisk: files.highRisk,
      });
    }
  }
  events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return { record: { ...record, code: { ...record.code, events, lastSyncedAt: now } }, audit };
}

const PR_EVENT: Record<string, CodeEventType | undefined> = {
  opened: 'pr-opened',
  updated: 'pr-updated',
  merged: 'pr-merged',
  declined: undefined,
};

export function applyPr(
  record: IssueRecord,
  d: Extract<Delivery, { kind: 'pr' }>,
  project: ProjectConfig,
  now: string,
  newId: () => string,
): { record: IssueRecord; audit: AuditEntry[] } {
  const { pr, action } = d;
  const existing = record.code.prs.find((p) => p.id === pr.id);
  const prs = [
    ...record.code.prs.filter((p) => p.id !== pr.id),
    {
      ...existing,
      id: pr.id,
      title: pr.title,
      state: pr.state,
      headSha: pr.headSha,
      repo: d.repo,
      ...(pr.url ? { url: pr.url } : {}),
    },
  ].sort((a, b) => a.id - b.id);
  const audit: AuditEntry[] = [];
  let events = record.code.events;
  const type = PR_EVENT[action];
  if (
    type &&
    pr.headSha &&
    !events.some((e) => e.type === type && e.prId === pr.id && shaMatch(e.sha, pr.headSha))
  ) {
    const files = classifyFiles(existing?.files, project.minorPaths, project.highRiskPaths);
    const event: CodeEvent = {
      at: iso(pr.at, now),
      type,
      sha: pr.headSha,
      prId: pr.id,
      ...(existing?.files ? { files: existing.files } : {}),
      class: files.class,
      highRisk: files.highRisk,
    };
    events = [...events, event].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  }
  let next: IssueRecord = {
    ...record,
    code: { ...record.code, source: d.host, prs, events, lastSyncedAt: now },
  };

  const version = next.versions[next.versions.length - 1];
  if ((action === 'opened' || action === 'merged') && version) {
    const source = `pr:${pr.id}:${action}`;
    if (!next.evidence.some((e) => e.source === source)) {
      next = {
        ...next,
        evidence: addEvidence(
          next.evidence,
          {
            id: newId(),
            kind: 'pr',
            by: 'unknown',
            at: iso(pr.at, now),
            version: version.v,
            codeBaseline: captureBaseline(next.code),
            source,
            state: 'valid',
          },
          now,
        ),
      };
      audit.push({
        at: now,
        type: 'evidence',
        detail: `PR #${pr.id} ${action === 'merged' ? 'merged' : 'opened'} against v${version.v}`,
      });
    }
  }
  return { record: next, audit };
}

/** Push commits that named no tracked issue (merge commits left out). */
function unlinkedOf(
  changes: readonly PushChange[],
  byKey: Map<string, Array<{ change: PushChange; commits: ParsedCommit[] }>>,
) {
  const linked = new Set<string>();
  for (const entries of byKey.values())
    for (const e of entries) for (const c of e.commits) linked.add(c.sha);
  return changes.flatMap((change) =>
    change.commits
      .filter((c) => c.mergeOfPr === undefined && !linked.has(c.sha))
      .map((commit) => ({ change, commit })),
  );
}

function activityOf(
  delivery: Extract<Delivery, { kind: 'push' | 'pr' }>,
  byKey: Map<string, Array<{ change: PushChange; commits: ParsedCommit[] }>>,
  unlinked: Array<{ change: PushChange; commit: ParsedCommit }>,
  linkedKeys: number,
  now: string,
): DeliveryActivity {
  const base = { repo: delivery.repo, host: delivery.host, at: now, learned: [] };
  if (delivery.kind === 'pr') {
    const { pr, action } = delivery;
    const url = pr.url ?? codeHostUrl(delivery.host, delivery.repo, { prId: pr.id });
    return {
      ...base,
      commits: [],
      unlinked:
        linkedKeys || action === 'declined' || !pr.headSha
          ? []
          : [
              {
                repo: delivery.repo,
                host: delivery.host,
                sha: pr.headSha,
                at: iso(pr.at, now),
                message: pr.title,
                branch: pr.branch,
                prId: pr.id,
                ...(pr.description ? { prDescription: pr.description } : {}),
                ...(url ? { url } : {}),
                pr: { id: pr.id, title: pr.title, state: pr.state, action },
              },
            ],
    };
  }
  const commits = new Map<string, { sha: string; at: string; linked: boolean }>();
  for (const entries of byKey.values())
    for (const e of entries)
      for (const c of e.commits)
        if (c.mergeOfPr === undefined)
          commits.set(c.sha, { sha: c.sha, at: iso(c.at, now), linked: true });
  for (const { commit } of unlinked)
    if (!commits.has(commit.sha))
      commits.set(commit.sha, { sha: commit.sha, at: iso(commit.at, now), linked: false });
  return {
    ...base,
    commits: [...commits.values()],
    unlinked: unlinked.map(({ change, commit }): StoredUnlinked => {
      const url = codeHostUrl(delivery.host, delivery.repo, { sha: commit.sha });
      return {
        repo: delivery.repo,
        host: delivery.host,
        sha: commit.sha,
        at: iso(commit.at, now),
        message: commit.message,
        branch: change.branch,
        ...(commit.author ? { author: commit.author } : {}),
        ...(commit.files ? { files: commit.files } : {}),
        ...(url ? { url } : {}),
      };
    }),
  };
}

function withoutAutoNotify(deps: CodeDeps): TrackingDeps {
  const rest: TrackingDeps = { ...deps };
  delete rest.autoNotify;
  return rest;
}

export async function recordCodeDelivery(deps: CodeDeps, delivery: Delivery): Promise<CodeOutcome> {
  if (delivery.kind === 'ping' || delivery.kind === 'ignored')
    return { status: 'ignored', issues: [] };
  if (delivery.deliveryId && (await deps.deliveries.seen(delivery.deliveryId)))
    return { status: 'duplicate', issues: [] };

  const demo = isDemoDelivery(delivery);
  // A simulated push never posts the automatic comment.
  const assessDeps: TrackingDeps = demo ? withoutAutoNotify(deps) : deps;
  const global = await ensureSetup(deps);
  const projects = global.projectKeys ?? [];
  const pushByKey: ReturnType<typeof keysForPush> =
    delivery.kind === 'push' ? keysForPush(delivery.changes, projects) : new Map();
  const unlinked = delivery.kind === 'push' ? unlinkedOf(delivery.changes, pushByKey) : [];
  if (delivery.kind === 'push' && delivery.host === 'bitbucket')
    await withFiles(deps, delivery.repo, pushByKey, deps.codeConnection ? unlinked : []);
  const keys =
    delivery.kind === 'push'
      ? [...pushByKey.keys()]
      : issueKeysFor({ branch: delivery.pr.branch, prTitle: delivery.pr.title }, projects);
  const activity = activityOf(delivery, pushByKey, unlinked, keys.length, deps.now());

  const done: string[] = [];
  for (const key of keys) {
    let issue;
    let project;
    try {
      ({ issue, project } = await readTrackedIssue(deps, global, key));
    } catch {
      deps.log?.(`ChangeGuard webhook: ${key} not found, skipped`);
      continue;
    }
    const now = deps.now();
    let record =
      (await deps.records.load(issue.projectKey, issue.id)) ??
      (await recordRequirementChange(assessDeps, { issueId: issue.id })).record;
    const applied =
      delivery.kind === 'push'
        ? applyPush(record, pushByKey.get(key)!, project, now)
        : applyPr(record, delivery, project, now, deps.newId);
    record = applied.record;
    await refreshIssue(assessDeps, record, issue, project, applied.audit);
    done.push(issue.key);
    if (delivery.kind === 'push') {
      const files = (pushByKey.get(key) ?? []).flatMap((e) =>
        e.commits.flatMap((c) => c.files ?? []),
      );
      activity.learned.push({
        projectKey: issue.projectKey,
        components: componentsOf(record, issue.tracked.components),
        files: [...new Set(files)],
      });
    }
  }
  if (deps.codeConnection && !demo) await noteActivity(deps.codeConnection, activity, deps.log);
  if (delivery.deliveryId) await deps.deliveries.remember(delivery.deliveryId);
  deps.log?.(
    `ChangeGuard webhook (${delivery.host} ${delivery.kind}): ${done.join(', ') || 'no linked issues'}`,
  );
  return { status: 'recorded', issues: done };
}
