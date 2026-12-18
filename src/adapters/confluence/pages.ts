/**
 * Confluence pages (T-1201, T-1203): read a linked page's title and current version number
 * (REST v2 `GET /wiki/api/v2/pages/{id}`, scope `read:page:confluence`), and search pages with
 * CQL for design doc suggestions (REST v1 `GET /wiki/rest/api/search`, scope `search:confluence`).
 * `asUser()` in the panel, `asApp()` only in triggers. Echo search lives in cql.ts.
 */
import { asApp, asUser, route } from '@forge/api';
import type { PageHit } from '../../core/design/suggest-query';
import type { ObservedPage } from '../../core/design/design-docs';

export type Who = 'app' | 'user';

export interface ConfluencePagesPort {
  /** The page as the caller sees it; undefined when it does not exist or the caller cannot see it. */
  getPage(pageId: string): Promise<ObservedPage | undefined>;
  /** Pages matching a CQL query, in Confluence's order. */
  searchPages(cql: string, limit: number): Promise<PageHit[]>;
}

const PAGE_ID = /^\d{1,20}$/;

interface RawPage {
  id?: string | number;
  title?: string;
  version?: { number?: number; createdAt?: string; authorId?: string };
  _links?: { webui?: string; base?: string };
}

/** Raw v2 page → ObservedPage. Exported for tests. */
export function toObservedPage(raw: RawPage, fallbackBase?: string): ObservedPage | undefined {
  const id = raw.id === undefined ? '' : String(raw.id);
  const version = raw.version?.number;
  if (!PAGE_ID.test(id) || typeof version !== 'number') return undefined;
  const at = raw.version?.createdAt ? Date.parse(raw.version.createdAt) : Number.NaN;
  const base = raw._links?.base ?? fallbackBase;
  const webui = raw._links?.webui;
  return {
    pageId: id,
    title: raw.title ?? `Page ${id}`,
    version,
    at: Number.isNaN(at) ? new Date(0).toISOString() : new Date(at).toISOString(),
    ...(raw.version?.authorId ? { by: raw.version.authorId } : {}),
    ...(base ? { base } : {}),
    ...(base && webui ? { url: `${base.replace(/\/+$/, '')}${webui}` } : {}),
  };
}

interface RawSearch {
  results?: Array<{
    title?: string;
    url?: string;
    content?: { id?: string | number; type?: string; title?: string };
    resultGlobalContainer?: { title?: string };
  }>;
  _links?: { base?: string };
}

/** Raw CQL search → page hits (pages only). Exported for tests. */
export function toPageHits(raw: RawSearch): PageHit[] {
  const base = raw._links?.base?.replace(/\/+$/, '');
  return (raw.results ?? []).flatMap((r) => {
    const id = r.content?.id === undefined ? '' : String(r.content.id);
    if (!PAGE_ID.test(id) || (r.content?.type && r.content.type !== 'page')) return [];
    const title = (r.content?.title ?? r.title ?? '').replace(/@@@(end)?hl@@@/g, '');
    const space = r.resultGlobalContainer?.title;
    return [
      {
        pageId: id,
        title: title || `Page ${id}`,
        ...(base && r.url ? { url: `${base}${r.url}` } : {}),
        ...(space ? { space } : {}),
      },
    ];
  });
}

export function createConfluencePages(who: Who): ConfluencePagesPort {
  const api = () => (who === 'app' ? asApp() : asUser());
  return {
    async getPage(pageId) {
      if (!PAGE_ID.test(pageId)) return undefined;
      const res = await api().requestConfluence(route`/wiki/api/v2/pages/${pageId}`, {
        headers: { Accept: 'application/json' },
      });
      if (res.status === 404 || res.status === 403) return undefined;
      if (!res.ok) throw new Error(`Confluence ${res.status} reading page ${pageId}`);
      return toObservedPage((await res.json()) as RawPage);
    },
    async searchPages(cql, limit) {
      const n = Math.max(1, Math.min(limit, 50));
      const res = await api().requestConfluence(
        route`/wiki/rest/api/search?cql=${cql}&limit=${String(n)}`,
        { headers: { Accept: 'application/json' } },
      );
      if (!res.ok) throw new Error(`Confluence search ${res.status}`);
      return toPageHits((await res.json()) as RawSearch);
    },
  };
}
