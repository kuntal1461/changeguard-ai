/** Confluence Cloud REST executor for the seed plan: the PAY space and the two demo pages. */
import { HttpError, type Http } from './http.ts';
import type { DemoPage } from './plan.ts';
import type { Outcome } from './jira.ts';

export interface PageRef {
  id: string;
  title: string;
  url: string;
}

interface PageJson {
  id: string;
  title: string;
  _links?: { webui?: string; base?: string };
}

export class ConfluenceSeeder {
  private spaceId: string | undefined;
  private readonly pages = new Map<string, PageRef>();

  private readonly http: Http;
  private readonly baseUrl: string;
  private readonly spaceKey: string;

  constructor(http: Http, baseUrl: string, spaceKey: string) {
    this.http = http;
    this.baseUrl = baseUrl;
    this.spaceKey = spaceKey;
  }

  private async findSpace(): Promise<string | undefined> {
    const res = await this.http<{ results: Array<{ id: string }> }>(
      'GET',
      `/wiki/api/v2/spaces?keys=${encodeURIComponent(this.spaceKey)}`,
    );
    return res.body.results[0]?.id;
  }

  async preflight(): Promise<{ errors: string[]; warnings: string[] }> {
    this.spaceId = await this.findSpace();
    return {
      errors: [],
      warnings: this.spaceId
        ? []
        : [`Confluence space ${this.spaceKey} is missing: --apply tries to create it.`],
    };
  }

  async ensureSpace(name: string): Promise<Outcome> {
    this.spaceId ??= await this.findSpace();
    if (this.spaceId) return 'skipped';
    try {
      await this.http('POST', '/wiki/api/v2/spaces', { json: { key: this.spaceKey, name } });
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      // Older sites: the v1 endpoint.
      await this.http('POST', '/wiki/rest/api/space', { json: { key: this.spaceKey, name } });
    }
    this.spaceId = await this.findSpace();
    if (!this.spaceId)
      throw new Error(
        `Could not create Confluence space ${this.spaceKey}; create it by hand and re-run.`,
      );
    return 'done';
  }

  private toRef(p: PageJson): PageRef {
    const webui = p._links?.webui ?? `/pages/${p.id}`;
    return { id: p.id, title: p.title, url: `${this.baseUrl}/wiki${webui}` };
  }

  async findPage(title: string): Promise<PageRef | undefined> {
    const cached = this.pages.get(title);
    if (cached) return cached;
    this.spaceId ??= await this.findSpace();
    if (!this.spaceId) return undefined;
    const res = await this.http<{ results: PageJson[] }>(
      'GET',
      `/wiki/api/v2/spaces/${this.spaceId}/pages?title=${encodeURIComponent(title)}&limit=5`,
    );
    const page = res.body.results.find((p) => p.title === title);
    if (!page) return undefined;
    const ref = this.toRef(page);
    this.pages.set(title, ref);
    return ref;
  }

  async ensurePage(page: DemoPage): Promise<Outcome> {
    if (await this.findPage(page.title)) return 'skipped';
    if (!this.spaceId) throw new Error(`Confluence space ${this.spaceKey} is missing`);
    const res = await this.http<PageJson>('POST', '/wiki/api/v2/pages', {
      json: {
        spaceId: this.spaceId,
        status: 'current',
        title: page.title,
        body: { representation: 'storage', value: page.body },
      },
    });
    this.pages.set(page.title, this.toRef(res.body));
    return 'done';
  }
}
