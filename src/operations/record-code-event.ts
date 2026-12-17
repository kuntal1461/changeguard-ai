/**
 * Code activity from repository webhooks (T-0405, T-0504, ADR-0002). For every issue key in a
 * push or PR: record the issue if it is new, add the commits as code events (known commits and
 * merge/squash copies of known PRs are skipped), update the PR, record PR sign-offs on open and
 * merge, then re-assess. Runs as the app.
 */
import type { CommitFilesPort } from '../adapters/code-hosts/commit-files';
import type { Delivery, ParsedCommit, PushChange } from '../adapters/code-hosts/webhook-payloads';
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
import { ensureSetup } from './setup';

export interface CodeDeps extends TrackingDeps {
  deliveries: DeliveryLog;
  /** Bitbucket commit file lists (optional: without it, file lists stay unknown = material). */
  commitFiles?: CommitFilesPort;
}

/** At most this many commits per delivery get their files fetched (a push lists at most 5). */
const MAX_FILE_LOOKUPS = 20;

/** Fill in missing file lists for the commits that link to tracked issues. */
async function withFiles(
  deps: CodeDeps,
  repo: string,
  byKey: Map<string, Array<{ change: PushChange; commits: ParsedCommit[] }>>,
): Promise<void> {
  if (!deps.commitFiles) return;
  const missing = new Map<string, ParsedCommit[]>();
  for (const entries of byKey.values())
    for (const e of entries)
      for (const c of e.commits)
        if (!c.files) missing.set(c.sha, [...(missing.get(c.sha) ?? []), c]);
  const found = new Map<string, string[]>();
  for (const sha of [...missing.keys()].slice(0, MAX_FILE_LOOKUPS)) {
    try {
      found.set(sha, await deps.commitFiles.filesFor(repo, sha));
    } catch (err) {
      deps.log?.(`ChangeGuard webhook: files for ${sha.slice(0, 7)} unknown (${String(err)})`);
    }
  }
  for (const entries of byKey.values())
    for (const e of entries)
      e.commits = e.commits.map((c) =>
        c.files || !found.has(c.sha) ? c : { ...c, files: found.get(c.sha)! },
      );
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
    const branchKeys = findIssueKeys(change.branch, projects, { anyCase: true });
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

function applyPush(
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

function applyPr(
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

export async function recordCodeDelivery(deps: CodeDeps, delivery: Delivery): Promise<CodeOutcome> {
  if (delivery.kind === 'ping' || delivery.kind === 'ignored')
    return { status: 'ignored', issues: [] };
  if (delivery.deliveryId && (await deps.deliveries.seen(delivery.deliveryId)))
    return { status: 'duplicate', issues: [] };

  const global = await ensureSetup(deps);
  const projects = global.projectKeys ?? [];
  const pushByKey = delivery.kind === 'push' ? keysForPush(delivery.changes, projects) : new Map();
  if (delivery.kind === 'push' && delivery.host === 'bitbucket')
    await withFiles(deps, delivery.repo, pushByKey);
  const keys =
    delivery.kind === 'push'
      ? [...pushByKey.keys()]
      : issueKeysFor({ branch: delivery.pr.branch, prTitle: delivery.pr.title }, projects);

  const done: string[] = [];
  for (const key of keys) {
    let issue;
    try {
      issue = await deps.jira.getIssue(key, global.acFieldId);
    } catch {
      deps.log?.(`ChangeGuard webhook: ${key} not found, skipped`);
      continue;
    }
    const now = deps.now();
    const project = await deps.config.getProject(issue.projectKey);
    let record =
      (await deps.records.load(issue.projectKey, issue.id)) ??
      (await recordRequirementChange(deps, { issueId: issue.id })).record;
    const applied =
      delivery.kind === 'push'
        ? applyPush(record, pushByKey.get(key)!, project, now)
        : applyPr(record, delivery, project, now, deps.newId);
    record = applied.record;
    await refreshIssue(deps, record, issue, project, applied.audit);
    done.push(issue.key);
  }
  if (delivery.deliveryId) await deps.deliveries.remember(delivery.deliveryId);
  deps.log?.(
    `ChangeGuard webhook (${delivery.host} ${delivery.kind}): ${done.join(', ') || 'no linked issues'}`,
  );
  return { status: 'recorded', issues: done };
}
