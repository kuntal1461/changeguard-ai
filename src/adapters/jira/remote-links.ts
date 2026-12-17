/**
 * Remote links on an issue (T-1302, FR-43): a confirmed commit or PR suggestion is added to the
 * issue as a web link. Written as the user (asUser), so Jira checks they may link issues. Uses
 * the existing write:jira-work scope. `globalId` makes it idempotent: Jira updates the link with
 * the same id instead of adding a second one.
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';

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
