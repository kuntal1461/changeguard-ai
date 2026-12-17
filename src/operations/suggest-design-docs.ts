/**
 * Design docs for one issue, as the signed-in user (T-1201 to T-1203):
 *   - getDesignDocs: the tracked docs and the sign-offs they are compared with;
 *   - suggestDesignDocs: Confluence pages found by CQL from the epic, components and summary
 *     keywords (FR-38), without pages already linked. Reads only;
 *   - linkDesignDoc: after the user confirms, adds a Jira remote link to the page as the user.
 *     Idempotent: an existing link to the page is reused, and the link has a fixed globalId.
 */
import { pageGlobalId } from '../adapters/jira/remote-links';
import { pageIdFromLink, type DesignDoc } from '../core/design/design-docs';
import {
  designSearchCql,
  rankSuggestions,
  type DesignSuggestion,
} from '../core/design/suggest-query';
import type { AccountId, Evidence, IssueRecord } from '../core/types';
import { copy } from '../shared/copy';
import type { TrackingDeps } from './deps';
import { currentRecord } from './open-issue';
import type { DesignDeps } from './sync-design-docs';

/** Panel deps with every design port present (all as the user). */
export interface DesignLinkDeps extends TrackingDeps {
  design: Required<DesignDeps>;
}

export interface DesignDocsState {
  issueKey: string;
  docs: DesignDoc[];
  /** Live sign-offs (not superseded), to say which ones a doc changed after. */
  evidence: Evidence[];
}

/** Docs as stored after the panel's sync; reading the issue first checks the user can see it. */
export async function getDesignDocs(
  deps: TrackingDeps & { design: DesignDeps },
  issueId: string,
): Promise<DesignDocsState> {
  const issue = await deps.jira.getIssue(issueId);
  const record = await deps.records.load(issue.projectKey, issue.id);
  const docs = await deps.design.store.load(issue.id);
  return {
    issueKey: issue.key,
    docs,
    evidence: (record?.evidence ?? []).filter((e) => e.state !== 'superseded'),
  };
}

export type SuggestOutcome = 'ok' | 'nothing-to-search';

export async function suggestDesignDocs(
  deps: DesignLinkDeps,
  issueId: string,
  limit = 5,
): Promise<{ outcome: SuggestOutcome; suggestions: DesignSuggestion[] }> {
  const issue = await deps.jira.getIssue(issueId);
  const ctx = await deps.design.links.designContext(issue.id);
  const input = {
    issueKey: issue.key,
    summary: ctx.summary,
    components: ctx.components,
    ...(ctx.epic ? { epic: ctx.epic } : {}),
  };
  const cql = designSearchCql(input);
  if (!cql) return { outcome: 'nothing-to-search', suggestions: [] };
  const [hits, links] = await Promise.all([
    deps.design.pages.searchPages(cql, 25),
    deps.design.links.list(issue.id),
  ]);
  const linked = links.flatMap((l) => {
    const id = pageIdFromLink(l);
    return id ? [id] : [];
  });
  return { outcome: 'ok', suggestions: rankSuggestions(hits, input, linked, limit) };
}

export interface LinkInput {
  issueId: string;
  pageId: string;
  /** The signed-in user (resolver context), never from the payload. */
  accountId: AccountId;
  /** Must be true: the user confirmed in the panel. */
  confirm: true;
}

export type LinkOutcome = 'linked' | 'already-linked';

export async function linkDesignDoc(
  deps: DesignLinkDeps,
  input: LinkInput,
): Promise<{ outcome: LinkOutcome; title: string; record: IssueRecord }> {
  if (input.confirm !== true) throw new Error('Linking a design doc needs confirmation.');
  if (!/^\d{1,20}$/.test(input.pageId)) throw new Error(`Bad page id: ${input.pageId}`);
  if (!input.accountId) throw new Error('Linking needs the signed-in user.');

  const issue = await deps.jira.getIssue(input.issueId);
  // Read as the user: they can link only a page they can see.
  const page = await deps.design.pages.getPage(input.pageId);
  if (!page) throw new Error(`Page ${input.pageId} not found or not visible`);

  const links = await deps.design.links.list(issue.id);
  const already = links.some((l) => pageIdFromLink(l) === input.pageId);
  if (!already) {
    const url =
      page.url ??
      (page.base
        ? `${page.base.replace(/\/+$/, '')}/pages/viewpage.action?pageId=${input.pageId}`
        : undefined);
    if (!url) throw new Error(`No link for page ${input.pageId}`);
    await deps.design.links.create(issue.id, {
      globalId: pageGlobalId(input.pageId),
      url,
      title: page.title,
      relationship: copy.design.relationship,
    });
  }

  // Sync and re-assess with the new doc (a page edited after a sign-off flags it at once).
  let record = await currentRecord(deps, issue.id);
  if (!already) {
    record = await deps.records.save({
      ...record,
      audit: [
        ...record.audit,
        {
          at: deps.now(),
          type: 'remediation',
          by: input.accountId,
          detail: copy.design.linkAudit(page.title),
        },
      ],
    });
  }
  deps.log?.(
    `ChangeGuard ${issue.key}: design page ${input.pageId} ${already ? 'already linked' : 'linked'}`,
  );
  return { outcome: already ? 'already-linked' : 'linked', title: page.title, record };
}
