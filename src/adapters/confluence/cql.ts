/**
 * Echo search in Confluence (FR-14, T-0703): CQL `text ~` for pages that still contain a removed
 * value, every form as an exact phrase (`GET /wiki/rest/api/search`).
 *
 * NOT LIVE YET: the manifest has no Confluence scope. The search needs `search:confluence`
 * (and `read:confluence-content.summary` for titles and excerpts), plus the app installed on
 * Confluence too. Until then production uses `disabledConfluenceSearch`, which finds nothing
 * and makes no call; `ECHO_SEARCH_CONFLUENCE` in shared/config/defaults.ts switches it on.
 */
import { asApp, asUser, route } from '@forge/api';
import type { Who } from '../jira/client';

export interface PageHit {
  pageId: string;
  title: string;
  /** Title and excerpt as plain text lines, for the matched line. */
  text: string;
}

export interface ConfluenceSearchPort {
  readonly enabled: boolean;
  search(cql: string, max: number): Promise<PageHit[]>;
}

/** CQL string literal: double quotes, with `"` and `\` escaped. */
const cqlString = (value: string) => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** `type = page AND (text ~ "\"1,00,000\"" OR …)`, optionally limited to some spaces. */
export function echoCql(forms: readonly string[], spaceKeys: readonly string[] = []): string {
  const terms = forms.map((f) => `text ~ ${cqlString(`"${f}"`)}`).join(' OR ');
  const spaces = spaceKeys.length ? ` AND space in (${spaceKeys.map(cqlString).join(', ')})` : '';
  return `type = page${spaces} AND (${terms})`;
}

interface RawResult {
  content?: { id?: string | number; title?: string; type?: string };
  title?: string;
  excerpt?: string;
}

/** Search excerpts mark hits with @@@hl@@@ … @@@endhl@@@ and may hold HTML entities. */
const cleanExcerpt = (s: string) =>
  s
    .replace(/@@@(end)?hl@@@/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

/** Raw search result → PageHit (pages only). Exported for tests. */
export function toPageHit(raw: RawResult): PageHit | undefined {
  const id = raw.content?.id;
  if (id === undefined || (raw.content?.type && raw.content.type !== 'page')) return undefined;
  const title = raw.content?.title ?? raw.title ?? '';
  return {
    pageId: String(id),
    title,
    text: [title, cleanExcerpt(raw.excerpt ?? '')].filter(Boolean).join('\n'),
  };
}

export function createConfluenceSearch(who: Who): ConfluenceSearchPort {
  const api = who === 'app' ? asApp() : asUser();
  return {
    enabled: true,
    async search(cql, max) {
      const res = await api.requestConfluence(
        route`/wiki/rest/api/search?cql=${cql}&limit=${String(max)}`,
        { headers: { Accept: 'application/json' } },
      );
      if (!res.ok)
        throw new Error(`Confluence ${res.status} on search: ${(await res.text()).slice(0, 300)}`);
      const body = (await res.json()) as { results?: RawResult[] };
      return (body.results ?? []).flatMap((r) => {
        const hit = toPageHit(r);
        return hit ? [hit] : [];
      });
    },
  };
}

/** No Confluence scope yet: finds nothing and calls nothing. */
export const disabledConfluenceSearch: ConfluenceSearchPort = {
  enabled: false,
  async search() {
    return [];
  },
};

/** In-memory port for tests. */
export class FakeConfluenceSearch implements ConfluenceSearchPort {
  readonly enabled = true;
  readonly queries: string[] = [];
  constructor(
    public hits: PageHit[] = [],
    private readonly match: (cql: string, hit: PageHit) => boolean = () => true,
  ) {}

  async search(cql: string, max: number): Promise<PageHit[]> {
    this.queries.push(cql);
    return structuredClone(this.hits.filter((h) => this.match(cql, h)).slice(0, max));
  }
}
