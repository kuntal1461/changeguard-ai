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
import { assessConfigFor } from './engine-config';
import { issueFacts } from './issue-facts';
import { applySeverityPolicy } from './severity-policy';
import { designDocsSafely } from './sync-design-docs';
import type { DesignDoc } from '../core/design/design-docs';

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
  /** Design docs already synced by the caller; otherwise synced here when deps.design is set. */
  designDocs?: readonly DesignDoc[],
): Promise<IssueRecord> {
  const docs =
    designDocs ??
    (deps.design ? (await designDocsSafely(deps, issue.id, record.code.events)).docs : []);
  const now = deps.now();
  const facts = { ...issueFacts(issue, record), ...(docs.length ? { designDocs: docs } : {}) };
  const result = assess(record, facts, assessConfigFor(project), now);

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
