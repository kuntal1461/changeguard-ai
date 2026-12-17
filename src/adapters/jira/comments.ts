/** Issue comments (remediation: "Notify QA", "Ask QA to retest"). Written as the user (asUser). */
import { route } from '@forge/api';
import type { AccountId } from '../../core/types';
import type { JiraRequester } from './client';

/** One piece of a comment line: plain text or an @mention. */
export type CommentPart = { text: string } | { mention: AccountId };

export interface JiraCommentsPort {
  /** Adds a comment; each inner list is one paragraph. Returns the comment id. */
  addComment(idOrKey: string, paragraphs: CommentPart[][]): Promise<{ id: string }>;
}

/** Paragraphs → Atlassian Document Format. Exported for tests. */
export function toAdf(paragraphs: CommentPart[][]) {
  return {
    type: 'doc',
    version: 1,
    content: paragraphs.map((parts) => ({
      type: 'paragraph',
      content: parts
        .filter((p) => !('text' in p) || p.text.length > 0)
        .map((p) =>
          'mention' in p
            ? { type: 'mention', attrs: { id: p.mention } }
            : { type: 'text', text: p.text },
        ),
    })),
  };
}

export function createJiraComments(jira: JiraRequester): JiraCommentsPort {
  return {
    async addComment(idOrKey, paragraphs) {
      const res = await jira.json<{ id: string }>(route`/rest/api/3/issue/${idOrKey}/comment`, {
        method: 'POST',
        body: { body: toAdf(paragraphs) },
      });
      return { id: String(res.id) };
    },
  };
}
