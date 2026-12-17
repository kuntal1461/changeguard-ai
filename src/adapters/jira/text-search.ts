/**
 * Echo search in Jira (FR-14, T-0703): JQL `text ~` for issues in the same project that still
 * contain a removed value, excluding the issue itself. The echo worker calls it as the app
 * (no user is present); text comes back as plain lines so the worker can quote the matched
 * line. Every form of the value is searched (T-0704: "1,00,000" and "100000" are not reliably
 * the same token in Jira's index; requirements.md P10). Uses read:jira-work.
 */
import { route } from '@forge/api';
import { adfToText } from '../../core/requirement/normalise';
import type { JiraRequester } from './client';
import { jqlString } from './search';

export interface TextHit {
  id: string;
  key: string;
  summary: string;
  /** Summary, description and (when given) acceptance criteria as plain text lines. */
  text: string;
}

export interface JiraTextSearchPort {
  search(jql: string, max: number, extraFields?: readonly string[]): Promise<TextHit[]>;
}

/**
 * `project = "PAY" AND issuekey != "PAY-102" AND (text ~ "\"1,00,000\"" OR text ~ "\"100000\"" …)`.
 * Each form is an exact-phrase search, so a grouped number is not split into loose words.
 */
export function echoJql(projectKey: string, issueKey: string, forms: readonly string[]): string {
  const terms = forms.map((f) => `text ~ ${jqlString(`"${f}"`)}`).join(' OR ');
  return `project = ${jqlString(projectKey)} AND issuekey != ${jqlString(issueKey)} AND (${terms}) ORDER BY updated DESC`;
}

interface RawHit {
  id: string | number;
  key: string;
  fields?: Record<string, unknown>;
}

/** Raw search issue → TextHit. Exported for tests. */
export function toTextHit(raw: RawHit, extraFields: readonly string[] = []): TextHit {
  const f = raw.fields ?? {};
  const summary = typeof f.summary === 'string' ? f.summary : '';
  const text = [summary, adfToText(f.description), ...extraFields.map((id) => adfToText(f[id]))]
    .filter(Boolean)
    .join('\n');
  return { id: String(raw.id), key: raw.key, summary, text };
}

export function createJiraTextSearch(jira: JiraRequester): JiraTextSearchPort {
  return {
    async search(jql, max, extraFields = []) {
      const page = await jira.json<{ issues?: RawHit[] }>(route`/rest/api/3/search/jql`, {
        method: 'POST',
        body: { jql, fields: ['summary', 'description', ...extraFields], maxResults: max },
      });
      return (page.issues ?? []).map((i) => toTextHit(i, extraFields));
    },
  };
}

/** In-memory port for tests: JQL is not parsed; `match` decides what a query returns. */
export class FakeJiraTextSearch implements JiraTextSearchPort {
  readonly queries: string[] = [];
  constructor(
    public hits: TextHit[] = [],
    private readonly match: (jql: string, hit: TextHit) => boolean = () => true,
  ) {}

  async search(jql: string, max: number): Promise<TextHit[]> {
    this.queries.push(jql);
    return structuredClone(this.hits.filter((h) => this.match(jql, h)).slice(0, max));
  }
}
