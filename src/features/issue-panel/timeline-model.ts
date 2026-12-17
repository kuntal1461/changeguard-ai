/**
 * Two-lane timeline view model (T-0108 spike, FR-17).
 * Pure: turns versions, code events and sign-offs into ordered columns the UI can draw.
 *
 * Layout: one column per moment, in time order.
 *   requirement lane : v1  v2  v3 …
 *   sign-off row     : Dev QA PO …
 *   code lane        : a1b2c3  7a8b9c …
 * Everything on the drifted lane after a stale sign-off is marked `stale`.
 */

export type LaneName = 'requirement' | 'code';

export interface TimelineVersion {
  v: number;
  at: string;
}

export interface TimelineCodeEvent {
  sha: string;
  at: string;
  label: string; // e.g. "push", "merged #57"
  material: boolean;
}

export interface TimelineSignOff {
  role: string; // short label: Dev, PR, QA, PO, UAT
  at: string;
  version: number;
  codeRef: string | null; // short sha the sign-off covered
  stale: boolean;
  staleLane?: LaneName;
  /** "Possibly stale" (amber): an epic or design changed; worth a quick check. */
  check?: boolean;
}

export interface TimelineInput {
  versions: TimelineVersion[];
  codeEvents: TimelineCodeEvent[];
  signOffs: TimelineSignOff[];
}

export type Column =
  | { kind: 'version'; at: string; label: string; stale: boolean }
  | { kind: 'code'; at: string; label: string; detail: string; material: boolean; stale: boolean }
  | {
      kind: 'signoff';
      at: string;
      label: string;
      detail: string;
      stale: boolean;
      check?: boolean;
    };

export interface TimelineModel {
  columns: Column[];
  /** Plain-language summary of what is stale, or null when everything is current. */
  staleSummary: string | null;
}

const byTime = (a: { at: string }, b: { at: string }) => a.at.localeCompare(b.at);

export function buildTimeline(input: TimelineInput): TimelineModel {
  const staleSignOffs = input.signOffs.filter((s) => s.stale && s.staleLane);
  // For each lane, the earliest stale sign-off decides where the red run starts.
  const staleFrom: Partial<Record<LaneName, string>> = {};
  for (const s of staleSignOffs) {
    const lane = s.staleLane as LaneName;
    const current = staleFrom[lane];
    if (current === undefined || s.at < current) staleFrom[lane] = s.at;
  }
  const isStaleAfter = (lane: LaneName, at: string) => {
    const from = staleFrom[lane];
    return from !== undefined && at > from;
  };

  const columns: Column[] = [
    ...input.versions.map((v): Column => ({
      kind: 'version',
      at: v.at,
      label: `v${v.v}`,
      stale: isStaleAfter('requirement', v.at),
    })),
    ...input.codeEvents.map((c): Column => ({
      kind: 'code',
      at: c.at,
      label: c.sha.slice(0, 7),
      detail: c.label,
      material: c.material,
      // only material code changes make a sign-off stale
      stale: c.material && isStaleAfter('code', c.at),
    })),
    ...input.signOffs.map((s): Column => ({
      kind: 'signoff',
      at: s.at,
      label: s.role,
      detail: `v${s.version}${s.codeRef ? ` · ${s.codeRef}` : ''}`,
      stale: s.stale,
      ...(s.check ? { check: true } : {}),
    })),
  ].sort(byTime);

  return { columns, staleSummary: summarise(staleSignOffs) };
}

function summarise(stale: TimelineSignOff[]): string | null {
  if (stale.length === 0) return null;
  return stale
    .map((s) =>
      s.staleLane === 'code'
        ? `${s.role} sign-off is stale: the code changed after it was tested`
        : `${s.role} sign-off is stale: the story changed after v${s.version} was approved`,
    )
    .join('. ');
}
