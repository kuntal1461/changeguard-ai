/**
 * Re-assess an issue and store the result: evidence states, assessment, audit entries for
 * evidence that just went stale, and the `changeguard` issue property (only when it changed).
 * Used by the issue trigger, the code webhook and the panel. When the caller is a background
 * path (deps.autoNotify set), the severity policy may then add one comment (T-0903).
 */
import type { IssueData } from '../adapters/jira/issues';
import { assess } from '../core/assess';
import { propertySummary, roleLabel } from '../core/summary/property-summary';
import type { AuditEntry, IssueRecord, ProjectConfig } from '../core/types';
import type { TrackingDeps } from './deps';
import { likelyAreasFor } from './code-connection';
import { assessConfigFor } from './engine-config';
import { issueFacts } from './issue-facts';
import { applySeverityPolicy } from './severity-policy';

const CAUSE: Record<string, string> = {
  requirement: 'the requirement changed',
  code: 'the code changed',
  design: 'the design changed',
};

export async function refreshIssue(
  deps: TrackingDeps,
  record: IssueRecord,
  issue: IssueData,
  project: ProjectConfig,
  extraAudit: AuditEntry[] = [],
): Promise<IssueRecord> {
  const now = deps.now();
  const areas = await likelyAreasFor(deps.codeConnection, record, deps.log);
  const result = assess(record, issueFacts(issue, record, areas), assessConfigFor(project), now);

  const audit = [...record.audit, ...extraAudit];
  for (const e of result.evidence) {
    const before = record.evidence.find((x) => x.id === e.id);
    if (e.state === 'stale' && before?.state !== 'stale') {
      audit.push({
        at: now,
        type: 'stale',
        detail: `${roleLabel(e.kind)} sign-off is now stale: ${CAUSE[e.staleCause ?? ''] ?? 'something changed'}`,
      });
    }
  }

  const saved = await deps.records.save({
    ...record,
    evidence: result.evidence,
    assessment: result.assessment,
    audit,
  });
  const next = propertySummary(saved.evidence, saved.assessment);
  const previous = record.assessment
    ? propertySummary(record.evidence, record.assessment)
    : undefined;
  if (JSON.stringify(next) !== JSON.stringify(previous)) {
    try {
      await deps.jira.setProperty(issue.id, next);
    } catch (err) {
      // A viewer without edit rights cannot write the property; the next trigger (as the app) will.
      deps.log?.(
        `ChangeGuard ${issue.key}: issue property not written (${err instanceof Error ? err.message : String(err)})`,
      );
    }
  }
  return applySeverityPolicy(deps, saved, project);
}
