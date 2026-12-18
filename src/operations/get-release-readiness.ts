/**
 * Release readiness and the stale table for one project (T-1101, T-1102; FR-20).
 *
 * Which issues: a JQL search made AS THE USER over the indexed `changeguard` issue property
 * (`changeguardStale = "true"`), so the page only lists issues the viewer can open, and it scales
 * with Jira's index rather than with a scan of app storage. The stored record of each hit then
 * supplies the detail (which sign-offs, why, the reason given), so the numbers always match the
 * issue panel. An issue whose property says stale but whose record no longer does is left out.
 * The page reads stored state only: nothing is re-assessed here.
 */
import type { ProjectPermissionsPort } from '../adapters/jira/permissions';
import {
  jqlString,
  type JiraSearchPort,
  type ProjectVersion,
  type SearchedIssue,
} from '../adapters/jira/search';
import type { ConfigStore } from '../adapters/storage/config';
import type { GateOverrideStore } from '../adapters/storage/gate-overrides';
import type { RecordStore } from '../adapters/storage/records';
import { byRoleOrder, gateBlockers, overrideCovers } from '../core/gate/release-gate';
import { roleLabel } from '../core/summary/property-summary';
import type { Band, DriftType, IsoTime, IssueRecord, ReleaseGateConfig } from '../core/types';

export const MAX_STALE_ISSUES = 300;
/** Records are read this many at a time. */
const READ_BATCH = 20;

export interface ReadinessDeps {
  /** Must act as the viewing user (asUser). */
  search: JiraSearchPort;
  records: Pick<RecordStore, 'load'>;
  config: Pick<ConfigStore, 'getProject'>;
  overrides: Pick<GateOverrideStore, 'load'>;
  /** Must act as the viewing user (asUser); asked only when overrides are allowed. */
  permissions: ProjectPermissionsPort;
  log?(message: string): void;
}

export interface StaleRow {
  issueId: string;
  key: string;
  summary: string;
  status: string;
  assignee?: string;
  fixVersions: string[];
  /** Role labels of the stale sign-offs, QA first. */
  roles: string[];
  /** What moved, one entry per kind. */
  drift: DriftType[];
  /** Stale sign-offs on this issue. */
  staleCount: number;
  /** Stale sign-offs per kind of change, for the cards. */
  staleByDrift: Partial<Record<DriftType, number>>;
  /** Stale sign-offs per role label, for the cards. */
  staleByRole: Record<string, number>;
  score: number;
  band: Band;
  /** Newest story version or material code change. */
  lastChangeAt?: IsoTime;
  /** The reason given for the newest story version. */
  reason?: string;
  /** The release gate would block this issue (when it is on). */
  blocksRelease: boolean;
  /** A project admin allowed it past the gate for the current state. */
  overridden: boolean;
}

export interface VersionCard {
  name: string;
  releaseDate?: string;
  /** Stale sign-offs on issues in this version. */
  staleApprovals: number;
  issues: number;
  byDrift: Record<DriftType, number>;
  /** Stale sign-offs counted by their issue's band. */
  byBand: Record<Band, number>;
  /** Stale sign-offs per role label. */
  byRole: Record<string, number>;
}

export interface Readiness {
  cards: VersionCard[];
  rows: StaleRow[];
  truncated: boolean;
  gate: ReleaseGateConfig;
  /** The viewer may give a gate override (gate on, overrides allowed, project admin). */
  canOverride: boolean;
}

export const staleJql = (projectKey: string) =>
  `project = ${jqlString(projectKey)} AND changeguardStale = "true" ORDER BY key ASC`;

export interface Hit {
  issue: SearchedIssue;
  record?: IssueRecord;
  overridden?: boolean;
}

/** One stale-table row from a search hit and its stored record; undefined when nothing is stale. */
export function staleRow(hit: Hit): StaleRow | undefined {
  const { issue, record } = hit;
  if (!record) return undefined;
  const stale = record.evidence.filter((e) => e.state === 'stale').sort(byRoleOrder);
  if (!stale.length) return undefined;
  const staleByDrift: Partial<Record<DriftType, number>> = {};
  const staleByRole: Record<string, number> = {};
  for (const e of stale) {
    const cause = e.staleCause ?? 'requirement';
    staleByDrift[cause] = (staleByDrift[cause] ?? 0) + 1;
    staleByRole[roleLabel(e.kind)] = (staleByRole[roleLabel(e.kind)] ?? 0) + 1;
  }
  const latest = record.versions[record.versions.length - 1];
  const lastCode = record.code.events
    .filter((c) => c.class === 'material')
    .reduce<IsoTime | undefined>((max, c) => (!max || c.at > max ? c.at : max), undefined);
  const lastChangeAt = [latest?.capturedAt, lastCode]
    .filter((x): x is IsoTime => Boolean(x))
    .sort()
    .pop();
  return {
    issueId: issue.id,
    key: issue.key,
    summary: issue.summary,
    status: issue.status,
    ...(issue.assignee ? { assignee: issue.assignee } : {}),
    fixVersions: issue.fixVersions,
    roles: [...new Set(stale.map((e) => roleLabel(e.kind)))],
    drift: (['requirement', 'code', 'design'] as const).filter((d) => staleByDrift[d]),
    staleCount: stale.length,
    staleByDrift,
    staleByRole,
    score: record.assessment?.score ?? 0,
    band: record.assessment?.band ?? 'Low',
    ...(lastChangeAt ? { lastChangeAt } : {}),
    ...(latest?.reason ? { reason: latest.reason } : {}),
    blocksRelease: gateBlockers(record).length > 0,
    overridden: Boolean(hit.overridden),
  };
}

const zeroBands = (): Record<Band, number> => ({ Low: 0, Medium: 0, High: 0, Critical: 0 });

/** One card per unreleased, unarchived fix version, in Jira's order. Pure. */
export function versionCards(versions: readonly ProjectVersion[], rows: readonly StaleRow[]) {
  return versions
    .filter((v) => !v.released && !v.archived)
    .map((v): VersionCard => {
      const card: VersionCard = {
        name: v.name,
        ...(v.releaseDate ? { releaseDate: v.releaseDate } : {}),
        staleApprovals: 0,
        issues: 0,
        byDrift: { requirement: 0, code: 0, design: 0 },
        byBand: zeroBands(),
        byRole: {},
      };
      for (const row of rows.filter((r) => r.fixVersions.includes(v.name))) {
        card.issues++;
        card.staleApprovals += row.staleCount;
        card.byBand[row.band] += row.staleCount;
        for (const [d, n] of Object.entries(row.staleByDrift) as Array<[DriftType, number]>) {
          card.byDrift[d] += n;
        }
        for (const [role, n] of Object.entries(row.staleByRole)) {
          card.byRole[role] = (card.byRole[role] ?? 0) + n;
        }
      }
      return card;
    });
}

/** Read records a few at a time; a record that fails to load counts as missing. */
export async function loadRecords(
  records: Pick<RecordStore, 'load'>,
  projectKey: string,
  issues: readonly SearchedIssue[],
  log?: (message: string) => void,
): Promise<Hit[]> {
  const hits: Hit[] = [];
  for (let i = 0; i < issues.length; i += READ_BATCH) {
    const batch = issues.slice(i, i + READ_BATCH);
    hits.push(
      ...(await Promise.all(
        batch.map(async (issue) => {
          try {
            const record = await records.load(projectKey, issue.id);
            return record ? { issue, record } : { issue };
          } catch (err) {
            log?.(`ChangeGuard: could not read the record of ${issue.key}: ${String(err)}`);
            return { issue };
          }
        }),
      )),
    );
  }
  return hits;
}

export async function getReleaseReadiness(
  deps: ReadinessDeps,
  projectKey: string,
): Promise<Readiness> {
  const [versions, found, config] = await Promise.all([
    deps.search.projectVersions(projectKey),
    deps.search.search(staleJql(projectKey), MAX_STALE_ISSUES),
    deps.config.getProject(projectKey),
  ]);
  const hits = await loadRecords(deps.records, projectKey, found.issues, deps.log);

  const gate = config.releaseGate;
  if (gate.enabled && gate.allowOverride) {
    await Promise.all(
      hits.map(async (hit) => {
        const blockers = gateBlockers(hit.record);
        if (!hit.record || !blockers.length) return;
        const override = await deps.overrides.load(projectKey, hit.issue.id);
        hit.overridden = overrideCovers(override, hit.record, blockers);
      }),
    );
  }

  const rows = hits.flatMap((h) => staleRow(h) ?? []);
  const cards = versionCards(versions, rows);

  const canOverride =
    gate.enabled && gate.allowOverride
      ? await deps.permissions.canAdministerProject(projectKey).catch(() => false)
      : false;

  return { cards, rows, truncated: found.truncated, gate, canOverride };
}
