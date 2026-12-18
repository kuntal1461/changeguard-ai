/**
 * Design drift in both directions (FR-37, T-1202, rule R16):
 *   - a design doc changed after development started, a PR or QA sign-off → that sign-off is
 *     "possibly stale" (amber) and the page compare is linked;
 *   - a design doc changed after the design review → the design review is stale;
 *   - the requirement changed after the design review → the design review is stale (the normal
 *     requirement drift in assess) and the docs are listed as "Update" in the impact set.
 * A repo design file counts as changed when a commit touched it after the sign-off. Pure.
 */
import { coveredSince } from '../evidence/lifecycle';
import type { Drift } from '../evidence/lifecycle';
import type { Evidence, EvidenceKind, IsoTime } from '../types';
import { compareUrl, versionAt, type DesignDoc } from './design-docs';

/** Sign-offs a design change makes "possibly stale". */
export const DESIGN_WATCHERS: ReadonlySet<EvidenceKind> = new Set(['dev-start', 'pr', 'qa']);

export interface DesignChange {
  doc: DesignDoc;
  /** Version current at the sign-off (undefined: the doc was new since). */
  from?: number;
  to: number;
  at: IsoTime;
  compareUrl?: string;
}

/** Docs that changed after this sign-off (or after its "not material" dismissal). */
export function designChangesAfter(e: Evidence, docs: readonly DesignDoc[]): DesignChange[] {
  const since = coveredSince(e);
  const t = Date.parse(since);
  const out: DesignChange[] = [];
  for (const doc of docs) {
    const after = doc.versions.filter((v) => Date.parse(v.at) > t);
    const last = after[after.length - 1];
    const first = after[0];
    if (!last || !first) continue;
    const from = versionAt(doc, since)?.version;
    if (from !== undefined && last.version <= from) continue;
    const link = from !== undefined ? compareUrl(doc, from, last.version) : undefined;
    out.push({
      doc,
      ...(from !== undefined ? { from } : {}),
      to: last.version,
      at: first.at,
      ...(link ? { compareUrl: link } : {}),
    });
  }
  return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** The lifecycle drift a design change causes for this sign-off, with its time; or null. */
export function designDriftFor(
  e: Evidence,
  docs: readonly DesignDoc[],
): { at: IsoTime; drift: Drift } | null {
  const review = e.kind === 'design-review';
  if (!review && !DESIGN_WATCHERS.has(e.kind)) return null;
  const first = designChangesAfter(e, docs)[0];
  if (!first) return null;
  return {
    at: first.at,
    drift: {
      cause: 'design',
      material: true,
      ...(review ? {} : { possibly: true }),
      since: { at: first.at },
    },
  };
}

const ROLE: Partial<Record<EvidenceKind, string>> = {
  'dev-start': 'development started',
  pr: 'the PR',
  qa: 'QA sign-off',
  'design-review': 'design review',
};

const label = (c: DesignChange) =>
  c.doc.kind === 'page'
    ? c.from !== undefined
      ? `"${c.doc.title}" changed (v${c.from} → v${c.to})`
      : `"${c.doc.title}" was added`
    : `${c.doc.title} changed in a commit`;

/**
 * R16's reason, from evidence after the lifecycle update: design changes after a sign-off, and a
 * requirement change after the design review. Undefined when neither applies.
 */
export function designDriftReason(
  evidence: readonly Evidence[],
  docs: readonly DesignDoc[],
  currentVersion: number,
): string | undefined {
  const parts: string[] = [];
  const live = evidence.filter((e) => e.state === 'stale' || e.state === 'possibly-stale');
  for (const e of live.filter((x) => x.staleCause === 'design')) {
    const changes = designChangesAfter(e, docs);
    if (!changes.length) continue;
    parts.push(`${changes.map(label).join(', ')} after ${ROLE[e.kind] ?? e.kind}`);
  }
  const review = live.find((e) => e.kind === 'design-review' && e.staleCause === 'requirement');
  if (review)
    parts.push(
      `The story changed after design review (v${review.version} → v${currentVersion})${docs.length ? '; update the design' : ''}`,
    );
  return parts.length ? [...new Set(parts)].join('; ') : undefined;
}
