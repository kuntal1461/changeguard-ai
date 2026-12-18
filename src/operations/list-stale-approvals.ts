/**
 * listStaleApprovals (FR-27, FR-30): the issues in a project whose sign-offs went stale,
 * sorted by risk, plus release readiness per unreleased fix version. The JQL search runs as
 * the user, so only issues they can open are listed; details come from stored records.
 */
import { jqlString, type JiraSearchPort, type SearchedIssue } from '../adapters/jira/search';
import type { RecordStore } from '../adapters/storage/records';
import { releaseReadiness } from '../core/summary/readiness';
import type { Band, DriftType, IssueRecord } from '../core/types';
import { issueRef, latestVersion, liveSignOffs, signOffCitation } from './citations';
import { coveredVersion } from '../core/evidence/lifecycle';
import { roleLabel } from '../core/summary/property-summary';

export interface StaleListDeps {
  /** Must act as the user (asUser). */
  search: JiraSearchPort;
  records: RecordStore;
  log?(message: string): void;
}

export interface StaleListInput {
  projectKey: string;
  fixVersion?: string;
  band?: Band;
  driftType?: DriftType;
  siteUrl?: string;
}

export const BANDS: readonly Band[] = ['Low', 'Medium', 'High', 'Critical'];
export const DRIFT_TYPES: readonly DriftType[] = ['requirement', 'code', 'design'];
/** At most this many issues are listed (one storage read each). */
export const STALE_LIST_MAX = 50;

/** A JQL string literal: quotes and backslashes escaped (the search adapter's). Pure. */
export { jqlString };

/** Fix versions with their released flag; unknown flags count as unreleased. Pure. */
export const fixVersionsOf = (hit: SearchedIssue) =>
  hit.fixVersionDetails ?? hit.fixVersions.map((name) => ({ name, released: false }));

/** The JQL over the indexed `changeguard` issue property. Pure. */
export function staleJql(input: StaleListInput): string {
  const parts = [`project = ${jqlString(input.projectKey)}`, 'changeguardStale = "true"'];
  if (input.fixVersion) parts.push(`fixVersion = ${jqlString(input.fixVersion)}`);
  if (input.band) parts.push(`changeguardBand = ${jqlString(input.band)}`);
  if (input.driftType) parts.push(`changeguardDrift = ${jqlString(input.driftType)}`);
  return `${parts.join(' AND ')} ORDER BY changeguardRisk DESC`;
}

/** One listed issue, from the search hit and its stored record. Pure. */
export function staleRow(hit: SearchedIssue, record: IssueRecord, siteUrl?: string) {
  const stale = liveSignOffs(record).filter((e) => e.state === 'stale');
  const latest = latestVersion(record);
  return {
    issue: issueRef(hit.key, siteUrl),
    summary: hit.summary,
    status: hit.status,
    fixVersions: [...hit.fixVersions],
    score: record.assessment?.score ?? 0,
    band: record.assessment?.band ?? ('Low' as Band),
    drift: [...(record.assessment?.drift ?? [])],
    staleRoles: [...new Set(stale.map((e) => roleLabel(e.kind)))],
    staleSignOffs: stale.map(signOffCitation),
    currentVersion: latest?.v ?? 0,
    approvedVersions: [...new Set(stale.map(coveredVersion))],
    ...(latest?.reason ? { latestReason: latest.reason } : {}),
    lastChangedAt: latest?.capturedAt ?? '',
  };
}

export type StaleRow = ReturnType<typeof staleRow>;

export async function listStaleApprovals(deps: StaleListDeps, input: StaleListInput) {
  const projectKey = input.projectKey.toUpperCase();
  const jql = staleJql({ ...input, projectKey });
  const [{ issues: hits, truncated }, versions] = await Promise.all([
    deps.search.search(jql, STALE_LIST_MAX),
    deps.search.projectVersions(projectKey),
  ]);
  const rows: StaleRow[] = [];
  let missingRecords = 0;
  await Promise.all(
    hits.map(async (hit) => {
      const record = await deps.records.load(projectKey, hit.id);
      if (!record) {
        missingRecords++;
        deps.log?.(`ChangeGuard ${hit.key}: flagged stale in Jira but no stored record`);
        return;
      }
      const row = staleRow(hit, record, input.siteUrl);
      // The property may lag the record: list only issues that are stale now.
      if (!row.staleSignOffs.length) return;
      if (input.band && row.band !== input.band) return;
      if (input.driftType && !row.drift.includes(input.driftType)) return;
      rows.push(row);
    }),
  );
  rows.sort(
    (a, b) =>
      b.score - a.score || a.issue.key.localeCompare(b.issue.key, undefined, { numeric: true }),
  );

  const byKey = new Map(hits.map((h) => [h.key, h]));
  const knownVersions = versions.filter((v) => !v.released && !v.archived).map((v) => v.name);
  const matchingVersions = input.fixVersion
    ? knownVersions.filter((v) => v === input.fixVersion)
    : knownVersions;
  // A filtered or incomplete result cannot establish overall release readiness.
  const readinessComplete = !truncated && !missingRecords && !input.band && !input.driftType;
  const readiness = releaseReadiness(
    rows.map((r) => ({
      fixVersions: fixVersionsOf(byKey.get(r.issue.key)!),
      band: r.band,
      drift: r.drift,
      staleRoles: r.staleRoles,
    })),
    matchingVersions,
  )
    .filter((r) => !input.fixVersion || r.fixVersion === input.fixVersion)
    .map((r) => ({ ...r, ready: r.ready && !readinessComplete ? null : r.ready }));

  return {
    projectKey,
    filters: {
      ...(input.fixVersion ? { fixVersion: input.fixVersion } : {}),
      ...(input.band ? { band: input.band } : {}),
      ...(input.driftType ? { driftType: input.driftType } : {}),
    },
    jql,
    staleCount: rows.length,
    /** True when the search hit the limit, so more stale issues may exist. */
    truncated,
    missingRecords,
    readinessComplete,
    issues: rows,
    releaseReadiness: readiness,
  };
}

export type StaleApprovals = Awaited<ReturnType<typeof listStaleApprovals>>;
