/**
 * The finding ChangeGuard publishes to Teamwork Graph for one issue (T-1502, FR-32). Pure.
 *
 * Deliberately small: which roles' sign-offs are out of date, the risk band and score, and the
 * kind of change (requirement, code, design). No requirement text, page titles, commits or
 * people, so it tells a reader no more than the issue panel shows anyone who can open the issue.
 */
import { sha256Hex } from '../util/sha256';
import type { Band, DriftType, IssueRecord } from '../types';
import { roleLabel } from './property-summary';

/** Teamwork Graph accepts at most 500 principals per object; above this we do not publish. */
export const MAX_FINDING_READERS = 500;

export interface GraphFinding {
  issueId: string;
  issueKey: string;
  projectKey: string;
  /** Role labels ("QA", "Product") whose sign-off is out of date or may be. Sorted. */
  roles: string[];
  /** "stale" when any sign-off is stale; "check" when they only may be out of date. */
  state: 'stale' | 'check';
  /** Why, from the stale sign-offs. Sorted; empty when unknown (for example an epic change). */
  causes: DriftType[];
  band: Band;
  score: number;
  /** Requirement version assessed. */
  version: number;
  /** Newest code event seen (commit), or '' without code. */
  codeState: string;
}

/** The finding for this record, or undefined when nothing is out of date. */
export function graphFinding(record: IssueRecord): GraphFinding | undefined {
  const a = record.assessment;
  if (!a) return undefined;
  const open = record.evidence.filter((e) => e.state === 'stale' || e.state === 'possibly-stale');
  if (open.length === 0) return undefined;
  const stale = open.filter((e) => e.state === 'stale');
  const causes = [
    ...new Set(open.flatMap((e) => (e.staleCause ? [e.staleCause] : []))),
  ].sort() as DriftType[];
  const latest = record.versions[record.versions.length - 1];
  return {
    issueId: record.issueId,
    issueKey: record.issueKey,
    projectKey: record.projectKey,
    roles: [...new Set(open.map((e) => roleLabel(e.kind)))].sort(),
    state: stale.length ? 'stale' : 'check',
    causes,
    band: a.band,
    score: a.score,
    version: latest?.v ?? a.version,
    codeState: record.code.events[record.code.events.length - 1]?.sha ?? '',
  };
}

/**
 * Idempotency key per issue + version + code state, also covering what the object says, who
 * may read it and which connection holds it: the same key means nothing to publish.
 */
export function findingFingerprint(
  finding: GraphFinding,
  readers: readonly string[],
  connectionId: string,
): string {
  return sha256Hex(
    JSON.stringify({
      connectionId,
      finding,
      readers: [...new Set(readers)].sort(),
    }),
  );
}
