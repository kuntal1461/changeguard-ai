/**
 * Release readiness (FR-27, design.md "Release readiness"): for each unreleased fix version,
 * how many approvals are stale, by band, drift type and role. Pure.
 */
import type { Band, DriftType } from '../types';

export interface StaleItem {
  fixVersions: ReadonlyArray<{ name: string; released: boolean }>;
  band: Band;
  drift: readonly DriftType[];
  staleRoles: readonly string[];
}

export interface ReleaseReadiness {
  fixVersion: string;
  /** Issues with at least one stale sign-off. */
  staleIssues: number;
  /** High and Critical issues: what the release gate would block. */
  blocking: number;
  byBand: Record<Band, number>;
  byDrift: Record<DriftType, number>;
  byRole: Record<string, number>;
  /** True when no issue in the version has a stale sign-off. */
  ready: boolean;
}

const BLOCKING: ReadonlySet<Band> = new Set(['High', 'Critical']);

const empty = (fixVersion: string): ReleaseReadiness => ({
  fixVersion,
  staleIssues: 0,
  blocking: 0,
  byBand: { Low: 0, Medium: 0, High: 0, Critical: 0 },
  byDrift: { requirement: 0, code: 0, design: 0 },
  byRole: {},
  ready: true,
});

/** One entry per unreleased fix version named by the items (plus any `include`d), sorted by name. */
export function releaseReadiness(
  items: readonly StaleItem[],
  include: readonly string[] = [],
): ReleaseReadiness[] {
  const out = new Map<string, ReleaseReadiness>();
  for (const name of include) out.set(name, empty(name));
  for (const item of items) {
    for (const fv of item.fixVersions) {
      if (fv.released && !include.includes(fv.name)) continue;
      const r = out.get(fv.name) ?? empty(fv.name);
      r.staleIssues++;
      r.ready = false;
      r.byBand[item.band]++;
      if (BLOCKING.has(item.band)) r.blocking++;
      for (const d of new Set(item.drift)) r.byDrift[d]++;
      for (const role of new Set(item.staleRoles)) r.byRole[role] = (r.byRole[role] ?? 0) + 1;
      out.set(fv.name, r);
    }
  }
  return [...out.values()].sort((a, b) =>
    a.fixVersion.localeCompare(b.fixVersion, undefined, { numeric: true }),
  );
}
