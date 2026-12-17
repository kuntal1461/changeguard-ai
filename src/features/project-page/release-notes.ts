/**
 * Release notes draft for one fix version (T-1205, FR-40). Pure. Each issue gets its summary and
 * current story version, then the reason given for each story change; issues whose sign-offs are
 * out of date are listed at the end to check before publishing. People edit the draft on the
 * project page; ChangeGuard writes nothing to Jira.
 */
import { byRoleOrder } from '../../core/gate/release-gate';
import { roleLabel } from '../../core/summary/property-summary';
import type { Hit } from '../../operations/get-release-readiness';
import { copy, joinList } from '../../shared/copy';

const t = copy.releaseNotes;

export function releaseNotesDraft(
  version: string,
  hits: readonly Hit[],
  truncatedAt?: number,
): string {
  const lines: string[] = [t.title(version), ''];
  if (!hits.length) lines.push(t.empty);
  const check: string[] = [];
  for (const { issue, record } of hits) {
    const latest = record?.versions[record.versions.length - 1];
    lines.push(t.issueLine(issue.key, issue.summary, latest?.v));
    if (record) {
      const reasons = record.versions.filter((v) => v.reason?.trim());
      lines.push(
        ...(reasons.length
          ? reasons.map((v) => t.reasonLine(v.v, v.reason!.trim()))
          : [t.noReason]),
      );
      const out = record.evidence
        .filter((e) => e.state === 'stale' || e.state === 'possibly-stale')
        .sort(byRoleOrder);
      if (out.length)
        check.push(
          t.checkLine(issue.key, joinList([...new Set(out.map((e) => roleLabel(e.kind)))])),
        );
    }
    lines.push('');
  }
  if (check.length) lines.push(t.checkHeading, ...check, '');
  if (truncatedAt) lines.push(t.truncated(truncatedAt), '');
  return lines.join('\n').trimEnd() + '\n';
}
