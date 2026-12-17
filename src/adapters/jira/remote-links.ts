/**
 * Jira remote links (T-1201, T-1203): read the links on an issue (to find linked Confluence
 * pages) and create one for a confirmed design doc. Creating uses a fixed `globalId` per page,
 * so Jira updates the same link instead of adding a second one (idempotent). Also reads the
 * epic (parent) and components used to suggest design docs. `read:jira-work` / `write:jira-work`.
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';

export interface RemoteLink {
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

export interface RemoteLinksPort {
  list(issueIdOrKey: string): Promise<RemoteLink[]>;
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

/** Raw remote links → RemoteLink[]. Exported for tests. */
export function toRemoteLinks(raw: RawLink[] | undefined): RemoteLink[] {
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

export function createRemoteLinks(jira: JiraRequester): RemoteLinksPort {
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
