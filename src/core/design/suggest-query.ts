/**
 * Suggested design docs (FR-38, T-1203), pure part: the Confluence CQL query built from the
 * issue's epic, components and summary keywords, and the ranking of what it returns.
 * The search itself runs as the user in adapters/confluence/pages.ts.
 */

export interface DesignSearchInput {
  issueKey: string;
  summary: string;
  components?: readonly string[];
  epic?: { key: string; summary?: string };
}

export interface PageHit {
  pageId: string;
  title: string;
  url?: string;
  /** Space key or name, when known. */
  space?: string;
}

export interface DesignSuggestion extends PageHit {
  /** Why it was suggested (worded in shared/copy.ts). */
  why: { designTitle: boolean; words: string[]; components: string[] };
  score: number;
}

const STOP = new Set(
  (
    'about above after again against also among and any are because been before being below between both ' +
    'but can could did does doing down during each for from further had has have having here how into ' +
    'its just more most must need needs not now off once only other our out over own same should some ' +
    'such than that the their them then there these they this those through too under until upon very ' +
    'was were what when where which while who will with would you your implement implementation add ' +
    'update change fix make allow support story task issue feature user users new when'
  ).split(' '),
);

/** Up to `max` distinct summary words worth searching for: 4+ letters, not stop words. */
export function designKeywords(text: string, max = 4): string[] {
  const words = (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
    (w) => w.length >= 4 && !STOP.has(w) && !/^\d+$/.test(w),
  );
  return [...new Set(words)].sort((a, b) => b.length - a.length).slice(0, max);
}

/** A CQL string literal: quotes and backslashes escaped, length capped. */
export const cqlString = (value: string): string =>
  `"${value.slice(0, 100).replace(/[\\"]/g, (c) => `\\${c}`)}"`;

const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;

/**
 * `type = page AND (text ~ "PAY-2" OR text ~ "PAY-1" OR title ~ "payments" OR title ~ "limit" …)
 * ORDER BY lastmodified DESC`, or undefined when there is nothing to search for.
 */
export function designSearchCql(input: DesignSearchInput): string | undefined {
  const terms: string[] = [];
  if (ISSUE_KEY.test(input.issueKey)) terms.push(`text ~ ${cqlString(input.issueKey)}`);
  if (input.epic && ISSUE_KEY.test(input.epic.key))
    terms.push(`text ~ ${cqlString(input.epic.key)}`);
  for (const c of (input.components ?? []).filter((x) => x.trim()).slice(0, 3))
    terms.push(`title ~ ${cqlString(c.trim())}`);
  const words = new Set([
    ...designKeywords(input.summary),
    ...designKeywords(input.epic?.summary ?? '', 2),
  ]);
  for (const w of words) terms.push(`title ~ ${cqlString(w)}`);
  if (!terms.length) return undefined;
  return `type = page AND (${terms.join(' OR ')}) ORDER BY lastmodified DESC`;
}

const DESIGN_TITLE = /\b(design|architecture|uml|diagram|sequence|spec|specification|hld|lld)\b/i;

/**
 * Best first, without pages already linked: design-like titles, then title keyword and
 * component matches. Capped at `max`.
 */
export function rankSuggestions(
  hits: readonly PageHit[],
  input: DesignSearchInput,
  linkedPageIds: readonly string[],
  max = 5,
): DesignSuggestion[] {
  const words = designKeywords(`${input.summary} ${input.epic?.summary ?? ''}`, 8);
  const comps = (input.components ?? []).map((c) => c.toLowerCase());
  const linked = new Set(linkedPageIds);
  const seen = new Set<string>();
  const out: DesignSuggestion[] = [];
  hits.forEach((h, order) => {
    if (linked.has(h.pageId) || seen.has(h.pageId)) return;
    seen.add(h.pageId);
    const title = h.title.toLowerCase();
    const designTitle = DESIGN_TITLE.test(h.title);
    const titleWords = words.filter((w) => title.includes(w));
    const compHits = comps.filter((c) => c && title.includes(c));
    const score = (designTitle ? 3 : 0) + titleWords.length + (compHits.length ? 2 : 0);
    const why = { designTitle, words: titleWords, components: compHits };
    // keep the search engine's order as the tie-break
    out.push({ ...h, why, score: score - order / 1000 });
  });
  return out.sort((a, b) => b.score - a.score).slice(0, max);
}
