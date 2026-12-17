/**
 * Changed files per commit from the Bitbucket Cloud API (ADR-0002 amendment, Dec 17).
 * Bitbucket push webhooks carry no file lists; without them every commit counts as material.
 * Uses a repository access token (encrypted Forge variable BITBUCKET_TOKEN) and the
 * manifest's external fetch permission for api.bitbucket.org.
 */
import { MAX_FILES } from './webhook-payloads';

export interface CommitFilesPort {
  /** Paths changed by the commit (new path, or old path for a deletion), capped at MAX_FILES. */
  filesFor(repo: string, sha: string): Promise<string[]>;
}

export type FetchLike = (
  url: string,
  init: { headers: Record<string, string> },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

interface DiffstatPage {
  values?: Array<{ new?: { path?: string } | null; old?: { path?: string } | null }>;
  next?: string;
}

const API = 'https://api.bitbucket.org/2.0/repositories';
/** "workspace/repo" with safe characters only, so nothing else can be put in the URL. */
const REPO = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
const SHA = /^[0-9a-f]{7,40}$/i;
const MAX_PAGES = 3;

/** Access tokens are one line of printable characters; anything else was set by mistake. */
const TOKEN = /^[\x21-\x7e]{20,}$/;

export function createBitbucketCommitFiles(token: string, fetchFn: FetchLike): CommitFilesPort {
  const ok = TOKEN.test(token.trim());
  return {
    async filesFor(repo, sha) {
      // Never put the token (or text derived from it) into an error message: errors are logged.
      if (!ok) throw new Error('BITBUCKET_TOKEN is not a valid access token (set it again)');
      if (!REPO.test(repo) || !SHA.test(sha))
        throw new Error(`Bad repository or commit: ${repo}@${sha}`);
      const files: string[] = [];
      let url: string | undefined = `${API}/${repo}/diffstat/${sha}?pagelen=100`;
      for (let page = 0; url && page < MAX_PAGES && files.length < MAX_FILES; page++) {
        // Only follow "next" links on the same API host.
        if (!url.startsWith(`${API}/`)) break;
        let res: Awaited<ReturnType<FetchLike>>;
        try {
          res = await fetchFn(url, {
            headers: { Authorization: `Bearer ${token.trim()}`, Accept: 'application/json' },
          });
        } catch {
          // The underlying error can echo request headers, so it is not passed on.
          throw new Error(`Bitbucket request failed for ${repo}@${sha.slice(0, 7)}`);
        }
        if (!res.ok) throw new Error(`Bitbucket diffstat ${res.status} for ${repo}@${sha}`);
        const body = (await res.json()) as DiffstatPage;
        for (const v of body.values ?? []) {
          const path = v.new?.path ?? v.old?.path;
          if (path) files.push(path);
        }
        url = body.next;
      }
      return [...new Set(files)].slice(0, MAX_FILES);
    },
  };
}
