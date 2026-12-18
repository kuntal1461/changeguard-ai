/**
 * Jira remote links on an issue. Two uses, both through `read:jira-work` / `write:jira-work`:
 *
 * - Code links (T-1302, FR-43): a confirmed commit or PR suggestion is added to the issue as a
 *   web link (`JiraRemoteLinksPort`). Written as the user (asUser), so Jira checks they may link
 *   issues. `globalId` makes it idempotent: Jira updates the link with the same id instead of
 *   adding a second one.
 * - Design docs (T-1201, T-1203): read the links on an issue (to find linked Confluence pages)
 *   and create one for a confirmed design doc (`DesignLinksPort`). Creating uses a fixed
 *   `globalId` per page, so it is idempotent too. Also reads the epic (parent) and components
 *   used to suggest design docs.
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';

// ---------------------------------------------------------------------------------------------
// Code links (T-1302)
// ---------------------------------------------------------------------------------------------

export interface RemoteLink {
  /** Stable per commit or PR, e.g. "changeguard:commit:w/repo:<sha>". */
  globalId: string;
  url: string;
  title: string;
  summary?: string;
}

export interface JiraRemoteLinksPort {
  addRemoteLink(issueKey: string, link: RemoteLink): Promise<void>;
}

/** The request body. Exported for tests. */
export const remoteLinkBody = (link: RemoteLink) => ({
  globalId: link.globalId,
  application: { type: 'com.changeguard.code', name: 'ChangeGuard' },
  object: {
    url: link.url,
    title: link.title.slice(0, 255),
    ...(link.summary ? { summary: link.summary.slice(0, 255) } : {}),
  },
});

export function createJiraRemoteLinks(jira: JiraRequester): JiraRemoteLinksPort {
  return {
    addRemoteLink: (issueKey, link) =>
      jira.send(route`/rest/api/3/issue/${issueKey}/remotelink`, {
        method: 'POST',
        body: remoteLinkBody(link),
      }),
  };
}

/** In-memory port for tests: keeps one link per issue and globalId, like Jira. */
export class FakeRemoteLinks implements JiraRemoteLinksPort {
  readonly links = new Map<string, RemoteLink>();
  calls = 0;
  failWith?: Error;

  async addRemoteLink(issueKey: string, link: RemoteLink): Promise<void> {
    this.calls++;
    if (this.failWith) throw this.failWith;
    this.links.set(`${issueKey}|${link.globalId}`, structuredClone(link));
  }
}

// ---------------------------------------------------------------------------------------------
// Design docs (T-1201, T-1203)
// ---------------------------------------------------------------------------------------------

/** A remote link as read back from an issue. */
export interface IssueRemoteLink {
  id: string;
  globalId?: string;
  url?: string;
  title?: string;
  applicationType?: string;
}

export interface NewRemoteLink {
  globalId: string;
  url: string;
  title: string;
  relationship: string;
}

export interface DesignContext {
  summary: string;
  components: string[];
  epic?: { key: string; summary?: string };
}

export interface DesignLinksPort {
  list(issueIdOrKey: string): Promise<IssueRemoteLink[]>;
  create(issueIdOrKey: string, link: NewRemoteLink): Promise<void>;
  /** Summary, component names and epic (parent) of the issue. */
  designContext(issueIdOrKey: string): Promise<DesignContext>;
}
/** globalId of the remote link ChangeGuard creates for a Confluence page. */
export const pageGlobalId = (pageId: string): string => `changeguard:confluence-page:${pageId}`;

type RawLink = {
  id?: string | number;
  globalId?: string;
  application?: { type?: string };
  object?: { url?: string; title?: string };
};

/** Raw remote links → IssueRemoteLink[]. Exported for tests. */
export function toRemoteLinks(raw: RawLink[] | undefined): IssueRemoteLink[] {
  return (raw ?? []).map((l) => ({
    id: String(l.id ?? ''),
    ...(l.globalId ? { globalId: l.globalId } : {}),
    ...(l.object?.url ? { url: l.object.url } : {}),
    ...(l.object?.title ? { title: l.object.title } : {}),
    ...(l.application?.type ? { applicationType: l.application.type } : {}),
  }));
}

interface RawContext {
  fields?: {
    summary?: string;
    components?: Array<{ name?: string }>;
    parent?: { key?: string; fields?: { summary?: string } };
  };
}

/** Raw issue (summary, components, parent) → DesignContext. Exported for tests. */
export function toDesignContext(raw: RawContext): DesignContext {
  const f = raw.fields ?? {};
  return {
    summary: f.summary ?? '',
    components: (f.components ?? []).flatMap((c) => (c.name ? [c.name] : [])),
    ...(f.parent?.key
      ? {
          epic: {
            key: f.parent.key,
            ...(f.parent.fields?.summary ? { summary: f.parent.fields.summary } : {}),
          },
        }
      : {}),
  };
}

export function createDesignLinks(jira: JiraRequester): DesignLinksPort {
  return {
    async list(issueIdOrKey) {
      return toRemoteLinks(
        await jira.json<RawLink[]>(route`/rest/api/3/issue/${issueIdOrKey}/remotelink`),
      );
    },
    create(issueIdOrKey, link) {
      return jira.send(route`/rest/api/3/issue/${issueIdOrKey}/remotelink`, {
        method: 'POST',
        body: {
          globalId: link.globalId,
          relationship: link.relationship,
          object: { url: link.url, title: link.title },
        },
      });
    },
    async designContext(issueIdOrKey) {
      return toDesignContext(
        await jira.json<RawContext>(
          route`/rest/api/3/issue/${issueIdOrKey}?fields=summary,components,parent`,
        ),
      );
    },
  };
}
