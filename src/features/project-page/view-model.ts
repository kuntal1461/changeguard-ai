/**
 * Project page view model (T-1101, T-1102): readiness → card lines, and the stale table's
 * filters. Pure; all words come from shared/copy.ts.
 */
import type { Band, DriftType } from '../../core/types';
import type { StaleRow, VersionCard } from '../../operations/get-release-readiness';
import { copy } from '../../shared/copy';

const p = copy.project;
const BANDS_DESC: readonly Band[] = ['Critical', 'High', 'Medium', 'Low'];
const DRIFTS: readonly DriftType[] = ['requirement', 'code', 'design'];
const ROLE_ORDER = ['QA', 'Product', 'UAT', 'Tech', 'Design', 'Dev'];
const byRole = (a: string, b: string) =>
  (ROLE_ORDER.indexOf(a) + 1 || 99) - (ROLE_ORDER.indexOf(b) + 1 || 99);

export interface CardView {
  name: string;
  headline: string;
  lines: string[];
  appearance: 'success' | 'warning' | 'error';
}

export function cardView(card: VersionCard): CardView {
  const headline = p.cardHeadline(
    card.name,
    card.staleApprovals,
    DRIFTS.map((d) => [p.cardDrift[d] ?? d, card.byDrift[d]] as [string, number]),
    (['Critical', 'High'] as const).map((b) => [b, card.byBand[b]] as [string, number]),
  );
  const lines: string[] = [];
  if (card.releaseDate) lines.push(p.releaseDate(card.releaseDate));
  if (!card.staleApprovals) {
    lines.push(p.cardReady);
  } else {
    lines.push(p.cardIssues(card.issues));
    const roles = Object.entries(card.byRole).sort(([a], [b]) => byRole(a, b));
    if (roles.length) lines.push(p.cardRoles(roles));
    const bands = BANDS_DESC.filter((b) => card.byBand[b] > 0).map(
      (b) => [b, card.byBand[b]] as [string, number],
    );
    if (bands.length) lines.push(p.cardBands(bands));
  }
  const severe = card.byBand.Critical + card.byBand.High;
  return {
    name: card.name,
    headline,
    lines,
    appearance: !card.staleApprovals ? 'success' : severe ? 'error' : 'warning',
  };
}

/** Empty string = any. `NO_VERSION` = issues without a fix version. */
export interface Filters {
  version: string;
  band: string;
  role: string;
  drift: string;
}

export const NO_VERSION = '__none__';
export const NO_FILTERS: Filters = { version: '', band: '', role: '', drift: '' };

export function filterRows(rows: readonly StaleRow[], f: Filters): StaleRow[] {
  return rows.filter(
    (r) =>
      (!f.version ||
        (f.version === NO_VERSION
          ? r.fixVersions.length === 0
          : r.fixVersions.includes(f.version))) &&
      (!f.band || r.band === f.band) &&
      (!f.role || r.roles.includes(f.role)) &&
      (!f.drift || r.drift.includes(f.drift as DriftType)),
  );
}

export interface Option {
  label: string;
  value: string;
}

/** Choices that occur in the rows (plus the unreleased versions), each list led by "Any". */
export function filterOptions(rows: readonly StaleRow[], cards: readonly VersionCard[]) {
  const any: Option = { label: p.filters.any, value: '' };
  const versions = [
    ...new Set([...cards.map((c) => c.name), ...rows.flatMap((r) => r.fixVersions)]),
  ];
  return {
    version: [
      any,
      ...versions.map((v) => ({ label: v, value: v })),
      ...(rows.some((r) => !r.fixVersions.length)
        ? [{ label: p.filters.noVersion, value: NO_VERSION }]
        : []),
    ],
    band: [
      any,
      ...BANDS_DESC.filter((b) => rows.some((r) => r.band === b)).map((b) => ({
        label: b,
        value: b,
      })),
    ],
    role: [
      any,
      ...[...new Set(rows.flatMap((r) => r.roles))]
        .sort(byRole)
        .map((r) => ({ label: r, value: r })),
    ],
    drift: [
      any,
      ...DRIFTS.filter((d) => rows.some((r) => r.drift.includes(d))).map((d) => ({
        label: p.drift[d] ?? d,
        value: d,
      })),
    ],
  };
}

/** Highest risk first, then by key. */
export const sortRows = (rows: readonly StaleRow[]): StaleRow[] =>
  [...rows].sort(
    (a, b) => b.score - a.score || a.key.localeCompare(b.key, undefined, { numeric: true }),
  );

/** "2026-12-15T10:40:00Z" → "15 Dec 2026, 10:40" (UTC, so tests and servers agree). */
export function shortTime(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const month = d.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${d.getUTCDate()} ${month} ${d.getUTCFullYear()}, ${hh}:${mm}`;
}
