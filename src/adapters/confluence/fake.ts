/** In-memory Confluence pages and Jira remote links for design doc tests. */
import type { ObservedPage } from '../../core/design/design-docs';
import type { PageHit } from '../../core/design/suggest-query';
import type {
  DesignContext,
  NewRemoteLink,
  IssueRemoteLink,
  DesignLinksPort,
} from '../jira/remote-links';
import type { ConfluencePagesPort } from './pages';

export class FakeConfluencePages implements ConfluencePagesPort {
  readonly pages = new Map<string, ObservedPage>();
  hits: PageHit[] = [];
  readonly queries: string[] = [];
  reads = 0;

  put(page: ObservedPage): void {
    this.pages.set(page.pageId, page);
  }

  /** A new version of the page, as an edit in Confluence makes. */
  edit(pageId: string, at: string): void {
    const p = this.pages.get(pageId)!;
    this.pages.set(pageId, { ...p, version: p.version + 1, at });
  }

  async getPage(pageId: string): Promise<ObservedPage | undefined> {
    this.reads++;
    const p = this.pages.get(pageId);
    return p ? { ...p } : undefined;
  }

  async searchPages(cql: string): Promise<PageHit[]> {
    this.queries.push(cql);
    return structuredClone(this.hits);
  }
}

export class FakeDesignLinks implements DesignLinksPort {
  readonly links = new Map<string, IssueRemoteLink[]>();
  readonly created: Array<{ issue: string; link: NewRemoteLink }> = [];
  context: DesignContext = { summary: '', components: [] };

  add(issueId: string, link: IssueRemoteLink): void {
    this.links.set(issueId, [...(this.links.get(issueId) ?? []), link]);
  }

  async list(issueId: string): Promise<IssueRemoteLink[]> {
    return structuredClone(this.links.get(issueId) ?? []);
  }

  async create(issueId: string, link: NewRemoteLink): Promise<void> {
    this.created.push({ issue: issueId, link: { ...link } });
    const list = (this.links.get(issueId) ?? []).filter((l) => l.globalId !== link.globalId);
    this.links.set(issueId, [
      ...list,
      {
        id: String(this.created.length),
        globalId: link.globalId,
        url: link.url,
        title: link.title,
      },
    ]);
  }

  async designContext(): Promise<DesignContext> {
    return structuredClone(this.context);
  }
}
