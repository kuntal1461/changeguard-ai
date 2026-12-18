/**
 * Track design artifacts (T-1201, FR-36): Confluence pages linked to the issue through Jira
 * remote links (their current page version) and repo design files from the issue's code events
 * (their commits). Stored under `design:{issueId}`; the engine reads them for design drift.
 * Every outside failure is logged and the stored state kept, so tracking never blocks a refresh.
 */
import type { ConfluencePagesPort } from '../adapters/confluence/pages';
import type { DesignLinksPort } from '../adapters/jira/remote-links';
import type { DesignStore } from '../adapters/storage/design-docs';
import {
  designFileCommits,
  MAX_DESIGN_DOCS,
  mergeDesignDocs,
  pageIdFromLink,
  type DesignDoc,
  type ObservedPage,
} from '../core/design/design-docs';
import type { CodeEvent } from '../core/types';
import { DESIGN_FILE_PATTERNS } from '../shared/config/defaults';
import type { TrackingDeps } from './deps';

export interface DesignDeps {
  store: DesignStore;
  /** Remote links and pages are read as the panel user, or as the app in triggers. */
  links?: DesignLinksPort;
  pages?: ConfluencePagesPort;
}

export interface DesignSync {
  docs: DesignDoc[];
  changed: boolean;
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** "https://site.atlassian.net/wiki" from a page link, for the compare link. */
const wikiBase = (url: string | undefined) => url?.match(/^(https:\/\/[^/]+\/wiki)\//)?.[1];

export async function syncDesignDocs(
  deps: Pick<TrackingDeps, 'design' | 'log'>,
  issueId: string,
  events: readonly CodeEvent[],
): Promise<DesignSync> {
  const design = deps.design;
  if (!design) return { docs: [], changed: false };
  const stored = await design.store.load(issueId);

  let linkedPageIds: string[] | undefined;
  const pages: ObservedPage[] = [];
  if (design.links && design.pages) {
    try {
      const links = await design.links.list(issueId);
      const bases = new Map<string, string>();
      linkedPageIds = [];
      for (const l of links) {
        const id = pageIdFromLink(l);
        if (!id || linkedPageIds.includes(id)) continue;
        linkedPageIds.push(id);
        const base = wikiBase(l.url);
        if (base) bases.set(id, base);
      }
      linkedPageIds = linkedPageIds.slice(0, MAX_DESIGN_DOCS);
      for (const id of linkedPageIds) {
        try {
          const page = await design.pages.getPage(id);
          if (page)
            pages.push(page.base || !bases.has(id) ? page : { ...page, base: bases.get(id)! });
        } catch (err) {
          deps.log?.(`ChangeGuard design: page ${id} not read (${message(err)})`);
        }
      }
    } catch (err) {
      linkedPageIds = undefined;
      deps.log?.(`ChangeGuard design: links of ${issueId} not read (${message(err)})`);
    }
  }

  const merged = mergeDesignDocs(stored, {
    ...(linkedPageIds ? { linkedPageIds } : {}),
    pages,
    files: designFileCommits(events, DESIGN_FILE_PATTERNS),
  });
  if (merged.changed) await design.store.save(issueId, merged.docs);
  return merged;
}

/** Like syncDesignDocs, but never throws: falls back to the stored docs, then to none. */
export async function designDocsSafely(
  deps: Pick<TrackingDeps, 'design' | 'log'>,
  issueId: string,
  events: readonly CodeEvent[],
): Promise<DesignSync> {
  try {
    return await syncDesignDocs(deps, issueId, events);
  } catch (err) {
    deps.log?.(`ChangeGuard design: sync failed for ${issueId} (${message(err)})`);
    try {
      return { docs: (await deps.design?.store.load(issueId)) ?? [], changed: false };
    } catch {
      return { docs: [], changed: false };
    }
  }
}
