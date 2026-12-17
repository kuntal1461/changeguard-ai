/** Design docs card (T-1201 to T-1203): tracked docs → what the card shows. Pure. */
import { currentVersion, type DesignDoc } from '../../core/design/design-docs';
import { designChangesAfter, DESIGN_WATCHERS } from '../../core/design/design-drift';
import type { DesignSuggestion } from '../../core/design/suggest-query';
import { roleLabel } from '../../core/summary/property-summary';
import type { Evidence } from '../../core/types';
import { copy } from '../../shared/copy';

export interface DesignDocRow {
  ref: string;
  title: string;
  version: string;
  url?: string;
  /** Set when the doc changed after a live sign-off. */
  changed?: { text: string; compareUrl?: string };
}

export interface DesignCardView {
  rows: DesignDocRow[];
  /** Offer CQL suggestions only while no Confluence page is linked (FR-38). */
  canSuggest: boolean;
}

export interface SuggestionRow {
  pageId: string;
  title: string;
  why: string;
  url?: string;
}

export function designCardView(
  docs: readonly DesignDoc[],
  evidence: readonly Evidence[],
): DesignCardView {
  const watched = evidence.filter(
    (e) => e.state !== 'superseded' && (DESIGN_WATCHERS.has(e.kind) || e.kind === 'design-review'),
  );
  const rows = docs.map((doc): DesignDocRow => {
    const now = currentVersion(doc);
    const version =
      doc.kind === 'page'
        ? copy.design.pageVersion(now?.version ?? 0)
        : copy.design.fileVersion(now?.version ?? 0, now?.sha);
    let changed: DesignDocRow['changed'];
    for (const e of watched) {
      const c = designChangesAfter(e, [doc])[0];
      if (!c) continue;
      changed = {
        text: copy.design.changedAfter(roleLabel(e.kind), c.from, c.to),
        ...(c.compareUrl ? { compareUrl: c.compareUrl } : {}),
      };
      break;
    }
    return {
      ref: doc.ref,
      title: doc.title,
      version,
      ...(doc.url ? { url: doc.url } : {}),
      ...(changed ? { changed } : {}),
    };
  });
  return { rows, canSuggest: !docs.some((d) => d.kind === 'page') };
}

export const suggestionRows = (list: readonly DesignSuggestion[]): SuggestionRow[] =>
  list.map((s) => ({
    pageId: s.pageId,
    title: s.title,
    why: copy.design.why(s.why),
    ...(s.url ? { url: s.url } : {}),
  }));
