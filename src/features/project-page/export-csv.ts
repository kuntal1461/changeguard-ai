/**
 * CSV audit export for one fix version (T-1106, FR-27). Pure. One row per sign-off; an issue
 * with no sign-off (or not checked yet) gets one row so nothing in the release goes missing.
 * RFC 4180 quoting, CRLF line ends, and cells that a spreadsheet would run as a formula
 * (starting with = + - @, tab or carriage return) are prefixed with an apostrophe.
 */
import { roleLabel } from '../../core/summary/property-summary';
import type { Evidence, IssueRecord } from '../../core/types';
import { copy } from '../../shared/copy';
import type { Hit } from '../../operations/get-release-readiness';
import { codeApproved, howSignedOff } from './audit-model';

const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: string | number | undefined | null): string {
  let s = value === undefined || value === null ? '' : String(value);
  if (FORMULA_START.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const toCsv = (rows: ReadonlyArray<ReadonlyArray<string | number | undefined>>): string =>
  rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

const c = copy.csv;

function signOffRow(
  hit: Hit,
  record: IssueRecord,
  e: Evidence,
): Array<string | number | undefined> {
  const latest = record.versions[record.versions.length - 1];
  return [
    ...issueCells(hit),
    roleLabel(e.kind),
    e.by,
    e.at,
    howSignedOff(e.source),
    e.version,
    latest?.v,
    codeApproved(e) ?? '',
    c.state[e.state] ?? e.state,
    e.state === 'stale' || e.state === 'possibly-stale'
      ? (copy.project.drift[e.staleCause ?? 'requirement'] ?? '')
      : '',
    e.dismissal?.reason ?? '',
    latest?.reason ?? '',
    record.assessment?.score ?? 0,
    record.assessment?.band ?? 'Low',
  ];
}

const issueCells = (hit: Hit) => [
  hit.issue.key,
  hit.issue.summary,
  hit.issue.status,
  hit.issue.fixVersions.join('; '),
];

function emptyRow(hit: Hit, state: string): Array<string | number | undefined> {
  const r = hit.record;
  const latest = r?.versions[r.versions.length - 1];
  return [
    ...issueCells(hit),
    '',
    '',
    '',
    '',
    '',
    latest?.v,
    '',
    state,
    '',
    '',
    latest?.reason ?? '',
    r?.assessment?.score ?? '',
    r?.assessment?.band ?? '',
  ];
}

export function exportRows(hits: readonly Hit[]): Array<Array<string | number | undefined>> {
  return hits.flatMap((hit) => {
    if (!hit.record) return [emptyRow(hit, c.notTracked)];
    if (!hit.record.evidence.length) return [emptyRow(hit, c.notApproved)];
    const record = hit.record;
    return [...record.evidence]
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((e) => signOffRow(hit, record, e));
  });
}

/** The whole file: header plus rows. */
export function auditCsv(hits: readonly Hit[]): { text: string; rows: number } {
  const rows = exportRows(hits);
  return { text: toCsv([c.columns, ...rows]), rows: rows.length };
}
