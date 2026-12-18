/**
 * Confirm or reject a link suggestion (T-1302, FR-43), as the viewing user (asUser).
 *
 * Confirm: the user must be able to open the issue and edit it (or administer the project). The
 * commit or PR is added to the issue as a remote link (idempotent: a stable globalId), then it is
 * applied to the issue's record exactly as if its message had named the issue, the issue is
 * re-assessed, the component-to-code map learns its files, the repository's linked share counts
 * it, and it leaves the unlinked list. Confirming the same pair again changes nothing.
 * Reject: remembered per project, so the pair is never suggested again.
 */
import type { JiraRemoteLinksPort } from '../adapters/jira/remote-links';
import type { ProjectPermissionsPort } from '../adapters/jira/permissions';
import type { CodeConnectionStore, StoredUnlinked } from '../adapters/storage/code-connection';
import type { IssueData } from '../adapters/jira/issues';
import type { ParsedCommit } from '../adapters/code-hosts/webhook-payloads';
import { learnAreas } from '../core/code/code-areas';
import { markLinked } from '../core/code/connection-health';
import { decisionKey } from '../core/code/link-inference';
import { shaMatch } from '../core/code/sha';
import type { AuditEntry } from '../core/types';
import { componentsOf } from './code-connection';
import type { TrackingDeps } from './deps';
import { applyPr, applyPush } from './record-code-event';
import { recordRequirementChange } from './record-requirement-change';
import { refreshIssue } from './refresh-issue';

export interface LinkDecisionDeps extends TrackingDeps {
  codeConnection: CodeConnectionStore;
  /** Must act as the viewing user (asUser). */
  remoteLinks: JiraRemoteLinksPort;
  /** Must act as the viewing user (asUser). */
  permissions: ProjectPermissionsPort;
}

export interface LinkDecisionInput {
  projectKey: string;
  accountId: string;
  repo: unknown;
  sha: unknown;
  issueKey: unknown;
  /** Set when the suggestion is a PR: a PR head and a commit can have the same id. */
  prId?: unknown;
}

export type LinkDecisionResult =
  | { ok: true; issueKey: string; already?: boolean }
  | { ok: false; reason: 'invalid' | 'not-found' | 'forbidden' | 'unavailable' };

const short = (sha: string) => sha.slice(0, 7);

function parse(input: LinkDecisionInput) {
  const { repo, sha, issueKey, projectKey, prId } = input;
  if (typeof repo !== 'string' || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return;
  if (typeof sha !== 'string' || !/^[0-9a-f]{7,64}$/i.test(sha)) return;
  if (typeof issueKey !== 'string' || !/^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(issueKey)) return;
  if (!issueKey.startsWith(`${projectKey}-`)) return;
  if (prId !== undefined && (typeof prId !== 'number' || !Number.isSafeInteger(prId) || prId < 0))
    return;
  return { repo, sha, issueKey, ...(prId !== undefined ? { prId } : {}) };
}

/** The issue as the user sees it, and whether they may change it. */
async function editableIssue(
  deps: LinkDecisionDeps,
  issueKey: string,
  projectKey: string,
): Promise<IssueData | 'not-found' | 'forbidden'> {
  let issue: IssueData;
  try {
    issue = await deps.jira.getIssue(issueKey);
  } catch {
    return 'not-found';
  }
  if (issue.projectKey !== projectKey) return 'not-found';
  const may = await deps.permissions.canEditIssueOrAdminister(issue.id).catch(() => false);
  return may ? issue : 'forbidden';
}

const isForbidden = (err: unknown) => {
  const status = (err as { status?: unknown } | undefined)?.status;
  return status === 401 || status === 403;
};

export async function rejectLink(
  deps: LinkDecisionDeps,
  input: LinkDecisionInput,
): Promise<LinkDecisionResult> {
  const p = parse(input);
  if (!p) return { ok: false, reason: 'invalid' };
  const issue = await editableIssue(deps, p.issueKey, input.projectKey);
  if (typeof issue === 'string') return { ok: false, reason: issue };
  const d = await deps.codeConnection.decisions(input.projectKey);
  const key = decisionKey(p.sha, p.issueKey, p.prId);
  if (!d.rejected.includes(key))
    await deps.codeConnection.saveDecisions(input.projectKey, {
      ...d,
      rejected: [...d.rejected, key],
    });
  return { ok: true, issueKey: p.issueKey };
}

export async function confirmLink(
  deps: LinkDecisionDeps,
  input: LinkDecisionInput,
): Promise<LinkDecisionResult> {
  const p = parse(input);
  if (!p) return { ok: false, reason: 'invalid' };
  const store = deps.codeConnection;
  // Permission first: "already confirmed" is only said to someone who may change the issue.
  const issue = await editableIssue(deps, p.issueKey, input.projectKey);
  if (typeof issue === 'string') return { ok: false, reason: issue };
  const decisions = await store.decisions(input.projectKey);
  if (
    decisions.confirmed.some(
      (c) =>
        c.repo === p.repo &&
        shaMatch(c.sha, p.sha) &&
        c.prId === p.prId &&
        c.issueKey === p.issueKey,
    )
  )
    return { ok: true, issueKey: p.issueKey, already: true };

  // The PR `prId`, or (without it) the commit: never the other one with the same id.
  const item = (await store.unlinked()).find(
    (u) => u.repo === p.repo && shaMatch(u.sha, p.sha) && u.pr?.id === p.prId,
  );
  if (!item) return { ok: false, reason: 'not-found' };

  if (item.url) {
    try {
      await deps.remoteLinks.addRemoteLink(issue.key, {
        globalId: item.pr
          ? `changeguard:pr:${item.repo}:${item.pr.id}`
          : `changeguard:commit:${item.repo}:${item.sha}`,
        url: item.url,
        title: item.pr ? `PR #${item.pr.id} ${item.pr.title}` : `Commit ${short(item.sha)}`,
        summary: item.pr ? item.repo : `${item.repo}: ${item.message}`,
      });
    } catch (err) {
      deps.log?.(`ChangeGuard: remote link on ${issue.key} not added (${String(err)})`);
      return { ok: false, reason: isForbidden(err) ? 'forbidden' : 'unavailable' };
    }
  }

  await applyToIssue(deps, item, issue, input.accountId);

  try {
    const map = learnAreas(
      await store.areas(input.projectKey),
      componentsOf(await deps.records.load(issue.projectKey, issue.id), issue.tracked.components),
      item.repo,
      item.files ?? [],
    );
    await store.saveAreas(input.projectKey, map);
    await store.updateRepo(item.repo, (prev) =>
      prev
        ? markLinked(prev, item.sha)
        : {
            repo: item.repo,
            host: item.host,
            firstSeenAt: item.at,
            lastDeliveryAt: item.at,
            deliveries: 0,
            recent: [],
          },
    );
  } catch (err) {
    deps.log?.(`ChangeGuard: code connection not updated after a confirmed link (${String(err)})`);
  }
  await store.removeUnlinked(item.repo, item.sha, item.pr?.id);
  await store.saveDecisions(input.projectKey, {
    ...decisions,
    confirmed: [
      ...decisions.confirmed,
      {
        repo: item.repo,
        sha: item.sha,
        ...(item.pr ? { prId: item.pr.id } : {}),
        issueKey: issue.key,
        by: input.accountId,
        at: deps.now(),
      },
    ],
  });
  return { ok: true, issueKey: issue.key };
}

/** Add the commit or PR to the issue's record as the webhook would have, then re-assess. */
async function applyToIssue(
  deps: LinkDecisionDeps,
  item: StoredUnlinked,
  issue: IssueData,
  accountId: string,
): Promise<void> {
  const now = deps.now();
  const project = await deps.config.getProject(issue.projectKey);
  const record =
    (await deps.records.load(issue.projectKey, issue.id)) ??
    (await recordRequirementChange(deps, { issueId: issue.id })).record;
  const applied = item.pr
    ? applyPr(
        record,
        {
          kind: 'pr',
          host: item.host,
          repo: item.repo,
          action: item.pr.action,
          pr: {
            id: item.pr.id,
            title: item.pr.title,
            state: item.pr.state,
            headSha: item.sha,
            branch: item.branch,
            at: item.at,
            ...(item.url ? { url: item.url } : {}),
          },
        },
        project,
        now,
        deps.newId,
      )
    : (() => {
        const commit: ParsedCommit = {
          sha: item.sha,
          at: item.at,
          message: item.message,
          ...(item.author ? { author: item.author } : {}),
          ...(item.files ? { files: [...item.files] } : {}),
        };
        const change = {
          branch: item.branch,
          createdBranch: false,
          truncated: false,
          commits: [commit],
        };
        return applyPush(record, [{ change, commits: [commit] }], project, now);
      })();
  const audit: AuditEntry[] = [
    ...applied.audit,
    {
      at: now,
      type: 'code',
      by: accountId,
      detail: item.pr
        ? `PR #${item.pr.id} linked to this issue from a ChangeGuard suggestion`
        : `Commit ${short(item.sha)} linked to this issue from a ChangeGuard suggestion`,
    },
  ];
  await refreshIssue(deps, applied.record, issue, project, audit);
}
