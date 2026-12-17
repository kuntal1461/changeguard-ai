/**
 * Release gate rules (T-1104, FR-25). Pure: works on the stored record only.
 * The gate blocks while the issue's risk band is High or Critical and at least one sign-off is
 * stale ("possibly stale" never blocks). An override covers the story version it was given on
 * and the stale sign-offs it named; a new edit or a newly stale sign-off needs a new one.
 */
import { coveredSince, coveredVersion } from '../evidence/lifecycle';
import type { Band, Evidence, EvidenceKind, IssueRecord } from '../types';

export const GATE_BANDS: readonly Band[] = ['High', 'Critical'];

/** The stale sign-offs that make the gate block, or [] when it would let the issue through. */
export function gateBlockers(record: IssueRecord | undefined): Evidence[] {
  if (!record?.assessment || !GATE_BANDS.includes(record.assessment.band)) return [];
  return record.evidence.filter((e) => e.state === 'stale');
}

export const latestVersion = (record: IssueRecord): number =>
  record.versions[record.versions.length - 1]?.v ?? 0;

export interface OverrideScope {
  version: number;
  signOffIds: readonly string[];
}

export function overrideCovers(
  override: OverrideScope | undefined,
  record: IssueRecord,
  blockers: readonly Evidence[],
): boolean {
  if (!override || override.version !== latestVersion(record)) return false;
  return blockers.every((b) => override.signOffIds.includes(b.id));
}

/** What the block message says about one stale sign-off. */
export interface BlockFacts {
  kind: EvidenceKind;
  /** Story version the sign-off covers. */
  from: number;
  /** Short commit the sign-off covered, if any. */
  sha?: string;
  /** Current story version. */
  now: number;
  /** Distinct material commits after the sign-off. */
  commitsSince: number;
}

const short = (sha: string) => sha.slice(0, 7);

export function blockFacts(e: Evidence, record: IssueRecord): BlockFacts {
  const since = coveredSince(e);
  const commits = new Set(
    record.code.events.filter((c) => c.class === 'material' && c.at > since).map((c) => c.sha),
  );
  const sha = e.codeBaseline.prs[0]?.headSha ?? e.codeBaseline.shas[0];
  return {
    kind: e.kind,
    from: coveredVersion(e),
    ...(sha ? { sha: short(sha) } : {}),
    now: latestVersion(record),
    commitsSince: commits.size,
  };
}

/** QA first, as the worked examples lead with it. */
const ORDER: readonly EvidenceKind[] = ['qa', 'product', 'uat', 'pr', 'design-review', 'dev-start'];
export const byRoleOrder = (a: { kind: EvidenceKind }, b: { kind: EvidenceKind }) =>
  ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind);
