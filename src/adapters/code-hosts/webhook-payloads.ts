/**
 * Bitbucket Cloud and GitHub webhook payloads → parsed deliveries (T-0407, ADR-0002).
 * GitHub pushes list files per commit (added/modified/removed); Bitbucket pushes have no file
 * lists (files unknown → material), list at most 5 commits and set `truncated`. Merge and squash
 * commits for a PR are flagged so they are not counted twice (the PR's own merged event covers them).
 */
import { header, type Headers } from './signature';

export const MAX_FILES = 100;

export type Host = 'github' | 'bitbucket';

export interface ParsedCommit {
  sha: string;
  at: string;
  message: string;
  author?: string;
  /** Undefined when the host does not send file lists (Bitbucket). */
  files?: string[];
  /** Set for a merge or squash commit of PR #n. */
  mergeOfPr?: number;
}

export interface ParsedPr {
  id: number;
  title: string;
  state: 'OPEN' | 'MERGED' | 'DECLINED';
  headSha: string;
  branch: string;
  url?: string;
  at: string;
  /** PR description, shortened; read only for link suggestions (T-1302). */
  description?: string;
}

const MAX_DESCRIPTION = 1000;
const desc = (d: unknown) =>
  typeof d === 'string' && d.trim() ? { description: d.slice(0, MAX_DESCRIPTION) } : {};

/** One branch updated by a push (Bitbucket can send several in one delivery). */
export interface PushChange {
  branch: string;
  /** The push created the branch: older parent-branch commits may be listed too. */
  createdBranch: boolean;
  /** Bitbucket lists at most 5 commits; more were pushed. */
  truncated: boolean;
  commits: ParsedCommit[];
}

export type Delivery =
  | { kind: 'ping'; host: Host }
  | { kind: 'ignored'; host?: Host; reason: string }
  | { kind: 'push'; host: Host; deliveryId?: string; repo: string; changes: PushChange[] }
  | {
      kind: 'pr';
      host: Host;
      deliveryId?: string;
      repo: string;
      action: 'opened' | 'updated' | 'merged' | 'declined';
      pr: ParsedPr;
    };

/** "Merge pull request #57 from …", "Merged in branch (pull request #57)", squash "Title (#57)". */
export function mergeOfPr(message: string): number | undefined {
  const first = message.split('\n')[0] ?? '';
  const m =
    /^Merge pull request #(\d+)\b/.exec(first) ??
    /^Merged in .*\(pull request #(\d+)\)/.exec(first) ??
    /\(#(\d+)\)\s*$/.exec(first);
  return m ? Number(m[1]) : undefined;
}

const capFiles = (files: string[]) => [...new Set(files)].slice(0, MAX_FILES);

/* ------------------------------------------------------------------ GitHub */

interface GhBody {
  ref?: string;
  created?: boolean;
  deleted?: boolean;
  action?: string;
  commits?: GhCommit[];
  repository?: { full_name?: string };
  pull_request?: {
    number: number;
    title?: string;
    body?: string | null;
    merged?: boolean;
    head?: { sha?: string; ref?: string };
    html_url?: string;
    merged_at?: string | null;
    closed_at?: string | null;
    updated_at?: string;
    created_at?: string;
  };
}

interface GhCommit {
  id: string;
  timestamp: string;
  message: string;
  distinct?: boolean;
  author?: { name?: string; username?: string };
  added?: string[];
  modified?: string[];
  removed?: string[];
}

function parseGitHub(event: string | undefined, body: GhBody, deliveryId?: string): Delivery {
  const repo: string = body?.repository?.full_name ?? '';
  if (event === 'ping') return { kind: 'ping', host: 'github' };
  if (event === 'push') {
    const ref: string = body.ref ?? '';
    if (!ref.startsWith('refs/heads/'))
      return { kind: 'ignored', host: 'github', reason: 'not a branch push' };
    if (body.deleted) return { kind: 'ignored', host: 'github', reason: 'branch deleted' };
    const commits: ParsedCommit[] = (body.commits ?? []).map((c) => {
      const pr = mergeOfPr(c.message);
      return {
        sha: c.id,
        at: c.timestamp,
        message: c.message,
        ...(c.author?.username || c.author?.name
          ? { author: (c.author.username ?? c.author.name)! }
          : {}),
        files: capFiles([...(c.added ?? []), ...(c.modified ?? []), ...(c.removed ?? [])]),
        ...(pr !== undefined ? { mergeOfPr: pr } : {}),
      };
    });
    return {
      kind: 'push',
      host: 'github',
      ...(deliveryId ? { deliveryId } : {}),
      repo,
      changes: [
        {
          branch: ref.slice('refs/heads/'.length),
          createdBranch: Boolean(body.created),
          truncated: false,
          commits,
        },
      ],
    };
  }
  if (event === 'pull_request') {
    const p = body.pull_request;
    const action = body.action ?? '';
    if (!p)
      return { kind: 'ignored', host: 'github', reason: 'pull_request without a pull request' };
    const mapped =
      action === 'opened' || action === 'reopened'
        ? 'opened'
        : action === 'synchronize' || action === 'edited'
          ? 'updated'
          : action === 'closed'
            ? p.merged
              ? 'merged'
              : 'declined'
            : undefined;
    if (!mapped) return { kind: 'ignored', host: 'github', reason: `pull_request ${action}` };
    return {
      kind: 'pr',
      host: 'github',
      ...(deliveryId ? { deliveryId } : {}),
      repo,
      action: mapped,
      pr: {
        id: p.number,
        title: p.title ?? '',
        state: mapped === 'merged' ? 'MERGED' : mapped === 'declined' ? 'DECLINED' : 'OPEN',
        headSha: p.head?.sha ?? '',
        branch: p.head?.ref ?? '',
        ...(p.html_url ? { url: p.html_url } : {}),
        at: p.merged_at ?? p.closed_at ?? p.updated_at ?? p.created_at ?? '',
        ...desc(p.body),
      },
    };
  }
  return { kind: 'ignored', host: 'github', reason: `event ${event ?? 'unknown'}` };
}

/* ------------------------------------------------------------------ Bitbucket */

interface BbCommit {
  hash: string;
  date: string;
  message?: string;
  author?: { raw?: string; user?: { account_id?: string } };
}
interface BbBody {
  repository?: { full_name?: string };
  push?: {
    changes?: Array<{
      new?: { type?: string; name?: string } | null;
      created?: boolean;
      truncated?: boolean;
      commits?: BbCommit[];
    }>;
  };
  pullrequest?: {
    id: number;
    title?: string;
    description?: string;
    state?: string;
    source?: { commit?: { hash?: string }; branch?: { name?: string } };
    links?: { html?: { href?: string } };
    updated_on?: string;
    created_on?: string;
  };
}

function parseBitbucket(event: string, body: BbBody, deliveryId?: string): Delivery {
  const repo: string = body?.repository?.full_name ?? '';
  if (event === 'repo:push') {
    const changes = (body.push?.changes ?? []).filter((c) => c.new?.type === 'branch');
    if (changes.length === 0)
      return { kind: 'ignored', host: 'bitbucket', reason: 'no branch changes' };
    const parsed: PushChange[] = changes.map((c) => ({
      branch: c.new?.name ?? '',
      createdBranch: Boolean(c.created),
      truncated: Boolean(c.truncated),
      commits: (c.commits ?? []).map((k) => {
        const pr = mergeOfPr(k.message ?? '');
        return {
          sha: k.hash,
          at: k.date,
          message: k.message ?? '',
          ...(k.author?.user?.account_id || k.author?.raw
            ? { author: (k.author.user?.account_id ?? k.author.raw)! }
            : {}),
          ...(pr !== undefined ? { mergeOfPr: pr } : {}),
        };
      }),
    }));
    return {
      kind: 'push',
      host: 'bitbucket',
      ...(deliveryId ? { deliveryId } : {}),
      repo,
      changes: parsed,
    };
  }
  const prEvents: Record<string, 'opened' | 'updated' | 'merged' | 'declined'> = {
    'pullrequest:created': 'opened',
    'pullrequest:updated': 'updated',
    'pullrequest:fulfilled': 'merged',
    'pullrequest:rejected': 'declined',
  };
  const action = prEvents[event];
  if (action) {
    const p = body.pullrequest;
    if (!p)
      return { kind: 'ignored', host: 'bitbucket', reason: `${event} without a pull request` };
    return {
      kind: 'pr',
      host: 'bitbucket',
      ...(deliveryId ? { deliveryId } : {}),
      repo,
      action,
      pr: {
        id: p.id,
        title: p.title ?? '',
        state: p.state === 'MERGED' ? 'MERGED' : p.state === 'DECLINED' ? 'DECLINED' : 'OPEN',
        headSha: p.source?.commit?.hash ?? '',
        branch: p.source?.branch?.name ?? '',
        ...(p.links?.html?.href ? { url: p.links.html.href } : {}),
        at: p.updated_on ?? p.created_on ?? '',
        ...desc(p.description),
      },
    };
  }
  return { kind: 'ignored', host: 'bitbucket', reason: `event ${event}` };
}

/** Headers + raw body → a parsed delivery. Never throws on bad input. */
export function parseDelivery(headers: Headers, rawBody: string): Delivery {
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return { kind: 'ignored', reason: 'body is not JSON' };
  }
  const gh = header(headers, 'x-github-event');
  if (gh) return parseGitHub(gh, (body ?? {}) as GhBody, header(headers, 'x-github-delivery'));
  const bb = header(headers, 'x-event-key');
  if (bb)
    return parseBitbucket(
      bb,
      (body ?? {}) as BbBody,
      header(headers, 'x-request-uuid') ?? header(headers, 'x-hook-uuid'),
    );
  return { kind: 'ignored', reason: 'unknown sender' };
}
