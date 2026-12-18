/**
 * Design artifacts (FR-36, T-1201): Confluence pages linked to the issue (with their page
 * version) and design files in the repo (`*.puml`, `*.mmd`, `*.drawio`, `docs/architecture/**`,
 * versioned by the commits that touched them). Kept per issue under `design:{issueId}`, outside
 * the issue record, so core/types.ts stays as agreed. Pure: no Forge, no clock.
 */
import { matchesAny } from '../code/paths';
import { shaMatch } from '../code/sha';
import type { AccountId, CodeEvent, IsoTime } from '../types';

export type DesignDocKind = 'page' | 'file';

export interface DesignDocVersion {
  /** Confluence page version, or 1, 2, 3 … for each commit that touched a repo file. */
  version: number;
  at: IsoTime;
  /** The commit, for repo files. */
  sha?: string;
  by?: AccountId;
}

export interface DesignDoc {
  /** Confluence page id, or "file:<path>" for a repo file. Used as Evidence.designDoc.pageId. */
  ref: string;
  kind: DesignDocKind;
  title: string;
  /** Page link (absolute), when known. */
  url?: string;
  /** Confluence site base, e.g. "https://site.atlassian.net/wiki", for the version compare link. */
  base?: string;
  /** Oldest first, capped at MAX_DOC_VERSIONS. */
  versions: DesignDocVersion[];
}

export const MAX_DESIGN_DOCS = 10;
export const MAX_DOC_VERSIONS = 20;

export const fileRef = (path: string): string => `file:${path}`;

/** A Confluence page as read now. */
export interface ObservedPage {
  pageId: string;
  title: string;
  version: number;
  at: IsoTime;
  by?: AccountId;
  url?: string;
  base?: string;
}

/** The Confluence page id a Jira remote link points at, if it points at one. */
export function pageIdFromLink(link: {
  url?: string;
  globalId?: string;
  applicationType?: string;
}): string | undefined {
  const fromGlobal = link.globalId?.match(/(?:^|[&:])pageId[=:](\d{1,20})(?:&|$)/);
  if (fromGlobal) return fromGlobal[1];
  const own = link.globalId?.match(/^changeguard:confluence-page:(\d{1,20})$/);
  if (own) return own[1];
  const url = link.url ?? '';
  const isConfluence =
    /\/wiki\//.test(url) || /confluence/i.test(link.applicationType ?? '') || /pageId=/.test(url);
  if (!isConfluence) return undefined;
  return (
    url.match(/[?&]pageId=(\d{1,20})/)?.[1] ??
    url.match(/\/pages\/(\d{1,20})(?:[/?#]|$)/)?.[1] ??
    undefined
  );
}

/** Commits that touched design files, per file, oldest first. */
export function designFileCommits(
  events: readonly CodeEvent[],
  patterns: readonly string[],
): Map<string, Array<{ sha: string; at: IsoTime; by?: AccountId }>> {
  const byPath = new Map<string, Array<{ sha: string; at: IsoTime; by?: AccountId }>>();
  const sorted = [...events].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  for (const e of sorted) {
    for (const path of e.files ?? []) {
      if (!matchesAny(path, patterns)) continue;
      const list = byPath.get(path) ?? [];
      if (!list.some((c) => shaMatch(c.sha, e.sha)))
        list.push({ sha: e.sha, at: e.at, ...(e.author ? { by: e.author } : {}) });
      byPath.set(path, list);
    }
  }
  return byPath;
}

const cap = (versions: DesignDocVersion[]) => versions.slice(-MAX_DOC_VERSIONS);

function mergePage(stored: DesignDoc | undefined, page: ObservedPage): DesignDoc {
  const versions = [...(stored?.versions ?? [])];
  const last = versions[versions.length - 1];
  if (!last || page.version > last.version)
    versions.push({ version: page.version, at: page.at, ...(page.by ? { by: page.by } : {}) });
  return {
    ref: page.pageId,
    kind: 'page',
    title: page.title,
    ...(page.url ? { url: page.url } : stored?.url ? { url: stored.url } : {}),
    ...(page.base ? { base: page.base } : stored?.base ? { base: stored.base } : {}),
    versions: cap(versions),
  };
}

function mergeFile(
  stored: DesignDoc | undefined,
  path: string,
  commits: ReadonlyArray<{ sha: string; at: IsoTime; by?: AccountId }>,
): DesignDoc {
  const versions = [...(stored?.versions ?? [])];
  for (const c of commits) {
    if (versions.some((v) => v.sha && shaMatch(v.sha, c.sha))) continue;
    const next = (versions[versions.length - 1]?.version ?? 0) + 1;
    versions.push({ version: next, at: c.at, sha: c.sha, ...(c.by ? { by: c.by } : {}) });
  }
  return { ref: fileRef(path), kind: 'file', title: path, versions: cap(versions) };
}

/**
 * Stored docs + what was read now → the docs to keep. `pages` undefined means the links could
 * not be read: the stored pages stay. A linked page that could not be read stays as stored.
 * Pages no longer linked are dropped; repo files stay (their commits age out of the record).
 */
export function mergeDesignDocs(
  stored: readonly DesignDoc[],
  observed: {
    /** Page ids linked now, or undefined when the links could not be read. */
    linkedPageIds?: readonly string[];
    pages: readonly ObservedPage[];
    files: ReadonlyMap<string, ReadonlyArray<{ sha: string; at: IsoTime; by?: AccountId }>>;
  },
): { docs: DesignDoc[]; changed: boolean } {
  const byRef = new Map(stored.map((d) => [d.ref, d]));
  const pageIds =
    observed.linkedPageIds ?? stored.filter((d) => d.kind === 'page').map((d) => d.ref);
  const pages: DesignDoc[] = [];
  for (const id of [...new Set(pageIds)]) {
    const seen = observed.pages.find((p) => p.pageId === id);
    const old = byRef.get(id);
    if (seen) pages.push(mergePage(old, seen));
    else if (old) pages.push(old);
  }
  const paths = new Set([
    ...stored.filter((d) => d.kind === 'file').map((d) => d.title),
    ...observed.files.keys(),
  ]);
  const files = [...paths].map((p) =>
    mergeFile(byRef.get(fileRef(p)), p, observed.files.get(p) ?? []),
  );
  const docs = [...pages, ...files].slice(0, MAX_DESIGN_DOCS);
  return { docs, changed: JSON.stringify(docs) !== JSON.stringify(stored) };
}

export const currentVersion = (doc: DesignDoc): DesignDocVersion | undefined =>
  doc.versions[doc.versions.length - 1];

/** The version that was current at `at` (undefined: the doc had no known version then). */
export function versionAt(doc: DesignDoc, at: IsoTime): DesignDocVersion | undefined {
  const t = Date.parse(at);
  return [...doc.versions].reverse().find((v) => Date.parse(v.at) <= t);
}

/** Confluence's page history compare between two versions; undefined for repo files. */
export function compareUrl(doc: DesignDoc, from: number, to: number): string | undefined {
  if (doc.kind !== 'page' || !doc.base || from >= to) return undefined;
  const base = doc.base.replace(/\/+$/, '');
  return `${base}/pages/diffpagesbyversion.action?pageId=${encodeURIComponent(doc.ref)}&selectedPageVersions=${from}&selectedPageVersions=${to}`;
}

/** The doc a design review binds to (Evidence.designDoc): the one changed most recently. */
export function primaryDoc(docs: readonly DesignDoc[]): DesignDoc | undefined {
  return [...docs]
    .filter((d) => currentVersion(d))
    .sort((a, b) => Date.parse(currentVersion(b)!.at) - Date.parse(currentVersion(a)!.at))[0];
}
