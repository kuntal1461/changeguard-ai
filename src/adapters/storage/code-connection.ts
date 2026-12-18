/**
 * Code connection state (T-1301, T-1302, T-1303), kept outside the issue records:
 *
 * - `code:repos`: per repository, when webhooks last arrived and its recent commits, each
 *   marked linked or not (`RepoActivity`). At most 20 repositories (oldest delivery dropped).
 * - `code:unlinked`: the last 50 commits and PRs that named no tracked issue, for link
 *   suggestions. Messages, descriptions and file lists are shortened.
 * - `code:links:{projectKey}`: confirmed and rejected suggestions (200 each).
 * - `code:areas:{projectKey}`: the component-to-code map.
 */
import type { CodeAreaMap } from '../../core/code/code-areas';
import type { RepoActivity } from '../../core/code/connection-health';
import type { UnlinkedChange } from '../../core/code/link-inference';
import { shaMatch } from '../../core/code/sha';
import type { PrState } from '../../core/types';
import type { KeyValueStore } from './kv';

export const MAX_REPOS = 20;
export const MAX_UNLINKED = 50;
export const MAX_DECISIONS = 200;
const MAX_UNLINKED_FILES = 30;
const MAX_MESSAGE = 300;
const MAX_DESCRIPTION = 1000;

/** An unlinked commit or PR as stored, with what is needed to apply it once confirmed. */
export interface StoredUnlinked extends UnlinkedChange {
  repo: string;
  host: 'github' | 'bitbucket';
  /** Link to the commit or PR on the code host. */
  url?: string;
  /** Set for a PR. */
  pr?: { id: number; title: string; state: PrState; action: 'opened' | 'updated' | 'merged' };
}

export interface ConfirmedLink {
  repo: string;
  sha: string;
  /** Set when the confirmed change was a PR (a PR head and a commit can share the id). */
  prId?: number;
  issueKey: string;
  by: string;
  at: string;
}

export interface LinkDecisions {
  /** `${sha}|${issueKey}` (see core decisionKey). */
  rejected: string[];
  confirmed: ConfirmedLink[];
}

export interface CodeConnectionStore {
  repos(): Promise<RepoActivity[]>;
  updateRepo(repo: string, fn: (prev: RepoActivity | undefined) => RepoActivity): Promise<void>;
  unlinked(): Promise<StoredUnlinked[]>;
  addUnlinked(items: readonly StoredUnlinked[]): Promise<void>;
  /** Removes the commit (no `prId`) or the PR `prId` with this id; never the other one. */
  removeUnlinked(repo: string, sha: string, prId?: number): Promise<void>;
  decisions(projectKey: string): Promise<LinkDecisions>;
  saveDecisions(projectKey: string, d: LinkDecisions): Promise<void>;
  areas(projectKey: string): Promise<CodeAreaMap>;
  saveAreas(projectKey: string, map: CodeAreaMap): Promise<void>;
}

const REPOS = 'code:repos';
const UNLINKED = 'code:unlinked';
const linksKey = (projectKey: string) => `code:links:${projectKey}`;
const areasKey = (projectKey: string) => `code:areas:${projectKey}`;

const cut = (s: string | undefined, n: number) => (s && s.length > n ? s.slice(0, n) : s);

/** Shorten the text and file lists so 50 items stay well inside one storage value. */
export function trimUnlinked(u: StoredUnlinked): StoredUnlinked {
  const message = cut(u.message.split('\n')[0] ?? '', MAX_MESSAGE) ?? '';
  const prDescription = cut(u.prDescription, MAX_DESCRIPTION);
  return {
    ...u,
    message,
    ...(prDescription !== undefined ? { prDescription } : {}),
    ...(u.files ? { files: u.files.slice(0, MAX_UNLINKED_FILES) } : {}),
    ...(u.pr ? { pr: { ...u.pr, title: cut(u.pr.title, MAX_MESSAGE) ?? '' } } : {}),
  };
}

const same = (a: { repo: string; sha: string }, b: { repo: string; sha: string }) =>
  a.repo === b.repo && shaMatch(a.sha, b.sha);

export function createCodeConnectionStore(kv: KeyValueStore): CodeConnectionStore {
  const loadRepos = async () => (await kv.get<Record<string, RepoActivity>>(REPOS)) ?? {};
  const loadUnlinked = async () => (await kv.get<StoredUnlinked[]>(UNLINKED)) ?? [];
  return {
    async repos() {
      return Object.values(await loadRepos());
    },
    async updateRepo(repo, fn) {
      const all = await loadRepos();
      all[repo] = fn(all[repo]);
      const keep = Object.values(all)
        .sort((a, b) => b.lastDeliveryAt.localeCompare(a.lastDeliveryAt))
        .slice(0, MAX_REPOS);
      await kv.set(REPOS, Object.fromEntries(keep.map((r) => [r.repo, r])));
    },
    unlinked: loadUnlinked,
    async addUnlinked(items) {
      if (!items.length) return;
      const list = await loadUnlinked();
      for (const item of items.map(trimUnlinked)) {
        const i = list.findIndex((x) => same(x, item) && x.pr?.id === item.pr?.id);
        if (i >= 0) list[i] = item;
        else list.push(item);
      }
      await kv.set(UNLINKED, list.slice(-MAX_UNLINKED));
    },
    async removeUnlinked(repo, sha, prId) {
      const list = await loadUnlinked();
      const next = list.filter((x) => !(same(x, { repo, sha }) && x.pr?.id === prId));
      if (next.length !== list.length) await kv.set(UNLINKED, next);
    },
    async decisions(projectKey) {
      const d = await kv.get<LinkDecisions>(linksKey(projectKey));
      return { rejected: d?.rejected ?? [], confirmed: d?.confirmed ?? [] };
    },
    async saveDecisions(projectKey, d) {
      await kv.set(linksKey(projectKey), {
        rejected: [...new Set(d.rejected)].slice(-MAX_DECISIONS),
        confirmed: d.confirmed.slice(-MAX_DECISIONS),
      });
    },
    async areas(projectKey) {
      return (await kv.get<CodeAreaMap>(areasKey(projectKey))) ?? {};
    },
    async saveAreas(projectKey, map) {
      await kv.set(areasKey(projectKey), map);
    },
  };
}
