/**
 * Release sign-off pack for one fix version (T-1204, FR-39), as CSV. Pure. One row per issue:
 * the story version that was approved (QA's sign-off, else Product's or UAT's), the code QA
 * tested, every current sign-off, the tests to rerun, the design page version and what changed
 * since sign-off. Reuses the audit export's CSV writer (quoting and formula guards).
 *
 * No Confluence page: the app has no Confluence scopes, so the pack is CSV only.
 */
import { roleLabel } from '../../core/summary/property-summary';
import type { Evidence, IssueRecord } from '../../core/types';
import type { Hit } from '../../operations/get-release-readiness';
import { copy } from '../../shared/copy';
import { codeApproved } from './audit-model';
import { toCsv } from './export-csv';

const t = copy.releasePack;
const APPROVALS = ['qa', 'product', 'uat'] as const;

const newest = (es: readonly Evidence[]) => [...es].sort((a, b) => b.at.localeCompare(a.at))[0];

/** The sign-off that approved the story: QA first, then Product, then UAT. */
export function approvalOf(record: IssueRecord): Evidence | undefined {
  for (const kind of APPROVALS) {
    const e = newest(record.evidence.filter((x) => x.kind === kind && x.state !== 'superseded'));
    if (e) return e;
  }
  return undefined;
}

const outOfDate = (e: Evidence) => e.state === 'stale' || e.state === 'possibly-stale';

type Row = Array<string | number | undefined>;

function packRow(hit: Hit): Row {
  const { issue, record } = hit;
  const head = [issue.key, issue.summary, issue.status];
  if (!record) return [...head, t.no, t.notTracked, '', '', '', '', '', '', '', '', '', '', ''];
  const latest = record.versions[record.versions.length - 1];
  const current = record.evidence.filter((e) => e.state !== 'superseded');
  const approval = approvalOf(record);
  const qa = newest(current.filter((e) => e.kind === 'qa'));
  const design = newest(current.filter((e) => e.kind === 'design-review' && e.designDoc));
  const changed = [
    ...new Set(
      current.filter(outOfDate).map((e) => copy.project.drift[e.staleCause ?? 'requirement'] ?? ''),
    ),
  ].filter(Boolean);
  const ready = Boolean(approval) && !current.some(outOfDate);
  const tests = (record.assessment?.impact ?? [])
    .filter((i) => i.kind === 'test' && i.key)
    .map((i) => i.key!);
  return [
    ...head,
    ready ? t.yes : t.no,
    approval ? approval.version : t.notApproved,
    latest?.v,
    approval ? roleLabel(approval.kind) : '',
    approval?.by ?? '',
    approval?.at ?? '',
    (qa ? codeApproved(qa) : null) ?? '',
    [...current]
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((e) => t.signOff(roleLabel(e.kind), e.version, copy.csv.state[e.state] ?? e.state))
      .join('; '),
    tests.join('; '),
    design?.designDoc ? t.designPage(design.designDoc.pageId, design.designDoc.version) : '',
    changed.length ? changed.join(', ') : t.none,
    record.assessment?.score ?? 0,
    record.assessment?.band ?? 'Low',
  ];
}

export function releasePackRows(hits: readonly Hit[]): Row[] {
  return hits.map(packRow);
}

/** The whole file: header plus one row per issue. */
export function releasePackCsv(hits: readonly Hit[]): { text: string; rows: number } {
  const rows = releasePackRows(hits);
  return { text: toCsv([t.columns, ...rows]), rows: rows.length };
}
