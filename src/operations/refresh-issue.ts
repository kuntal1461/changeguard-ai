/**
 * Re-assess an issue and store the result: evidence states, assessment, audit entries for
 * evidence that just went stale, and the `changeguard` issue property (only when it changed).
 * Used by the issue trigger, the code webhook and the panel. When the caller is a background
 * path (deps.autoNotify set), the severity policy may then add one comment (T-0903).
 *
 * Echoes (T-0703): stored echoes are kept only while their value is still one the requirement
 * removed. When the background paths (deps.echoes set) see a new version + removed values, they
 * queue one echo search; the echo worker stores what it finds through `options.echoes`.
 *
 * Design docs (T-1202): linked design docs feed design drift (R16). A caller that already
 * synced them passes `options.designDocs`; otherwise they are synced here when deps.design is set.
 *
 * Teamwork Graph (T-1502): when deps.publish is set (background paths only), the stored result is
 * published as the issue's finding, updated or withdrawn (`publish-finding.ts`); failures only log.
 */
import type { IssueData } from '../adapters/jira/issues';
import { coveredVersion } from '../core/evidence/lifecycle';
import { assess, type AssessResult, type IssueFacts } from '../core/assess';
import { deploymentDrift } from '../core/code/deploy-drift';
import {
  echoChanges,
  echoSignature,
  echoValues,
  keepCurrentEchoes,
  type EchoValue,
} from '../core/impact/echo-values';
import { propertySummary, roleLabel } from '../core/summary/property-summary';
import type { AuditEntry, Echo, IsoTime, IssueRecord, ProjectConfig } from '../core/types';
import type { TrackingDeps } from './deps';
import { likelyAreasFor } from './code-connection';
import { assessConfigFor } from './engine-config';
import { issueFacts } from './issue-facts';
import { applySeverityPolicy } from './severity-policy';
import { designDocsSafely } from './sync-design-docs';
import { publishFinding } from './publish-finding';
import type { DesignDoc } from '../core/design/design-docs';

/** A queued search that never finished is queued again after this long. */
const REQUEUE_AFTER_MS = 15 * 60 * 1000;

/** The values the current requirement removed, from an assessment's explained changes. */
export function echoValuesOf(record: IssueRecord, result: AssessResult): EchoValue[] {
  const liveEvidence = result.evidence.filter((e) => e.state !== 'superseded');
  const latest = record.versions[record.versions.length - 1];
  const from = liveEvidence.length ? Math.min(...liveEvidence.map(coveredVersion)) : Infinity;
  const steps = record.versions.filter((v) => v.v > from);
  const covered = new Set(liveEvidence.map(coveredVersion));
  const signed = record.versions.filter((v) => covered.has(v.v));
  return echoValues(
    echoChanges(result.context.requirementChanges, latest, liveEvidence.length > 0, steps, signed),
  );
}

/** Assess, keeping only echoes of values that are still removed. */
export function assessWithEchoes(
  record: IssueRecord,
  issue: IssueData,
  project: ProjectConfig,
  now: IsoTime,
  echoes?: readonly Echo[],
  likelyAreas: readonly string[] = [],
  extra: Pick<IssueFacts, 'deploymentDrift' | 'designDocs'> = {},
): { result: AssessResult; values: EchoValue[] } {
  const cfg = assessConfigFor(project);
  const facts = { ...issueFacts(issue, record, echoes, likelyAreas), ...extra };
  const first = assess(record, facts, cfg, now);
  const values = echoValuesOf(record, first);
  const kept = keepCurrentEchoes(facts.echoes, values);
  const result =
    kept.length === facts.echoes.length
      ? first
      : assess(record, { ...facts, echoes: kept }, cfg, now);
  return { result, values };
}

/** Queue one echo search per version + removed values (background paths only). */
async function queueEchoSearch(
  deps: TrackingDeps,
  record: IssueRecord,
  values: readonly EchoValue[],
): Promise<void> {
  if (!deps.echoes) return;
  const version = record.versions[record.versions.length - 1]?.v ?? 0;
  if (values.length === 0) {
    deps.log?.(`ChangeGuard ${record.issueKey}: no removed values on v${version}, no echo search`);
    return;
  }
  const signature = echoSignature(version, values);
  const now = deps.now();
  try {
    const mark = await deps.echoes.scans.get(record.issueId);
    const fresh =
      mark?.signature === signature &&
      (mark.state === 'done' || Date.parse(now) - Date.parse(mark.at) < REQUEUE_AFTER_MS);
    if (fresh) {
      deps.log?.(
        `ChangeGuard ${record.issueKey}: echo search for v${version} already ${mark.state}`,
      );
      return;
    }
    await deps.echoes.queue.push({
      issueId: record.issueId,
      projectKey: record.projectKey,
      version,
      signature,
    });
    await deps.echoes.scans.set(record.issueId, { signature, state: 'queued', at: now });
    deps.log?.(
      `ChangeGuard ${record.issueKey}: echo search queued for v${version} (${values.length} values)`,
    );
  } catch (err) {
    // Echoes are extra: a queue failure must not fail the trigger (the next edit retries).
    deps.log?.(
      `ChangeGuard ${record.issueKey}: echo search not queued (${err instanceof Error ? err.message : String(err)})`,
    );
  }
}

const CAUSE: Record<string, string> = {
  requirement: 'the requirement changed',
  code: 'the code changed',
  design: 'the design changed',
};

/** R17 facts from the deployments the last graph cross-check stored (storage only). */
async function storedDeploymentDrift(
  deps: TrackingDeps,
  record: IssueRecord,
): Promise<Pick<IssueFacts, 'deploymentDrift'>> {
  if (!deps.graphChecks) return {};
  try {
    const check = await deps.graphChecks.get(record.issueId);
    const drift = check
      ? deploymentDrift(record.evidence, record.code.events, check.deployments)
      : undefined;
    return drift ? { deploymentDrift: drift } : {};
  } catch (err) {
    deps.log?.(
      `ChangeGuard ${record.issueKey}: deployments not read (${err instanceof Error ? err.message : String(err)})`,
    );
    return {};
  }
}

export async function refreshIssue(
  deps: TrackingDeps,
  record: IssueRecord,
  issue: IssueData,
  project: ProjectConfig,
  extraAudit: AuditEntry[] = [],
  options: {
    echoes?: readonly Echo[];
    /** Design docs already synced by the caller; otherwise synced here when deps.design is set. */
    designDocs?: readonly DesignDoc[];
  } = {},
): Promise<IssueRecord> {
  const docs =
    options.designDocs ??
    (deps.design ? (await designDocsSafely(deps, issue.id, record.code.events)).docs : []);
  const now = deps.now();
  const areas = await likelyAreasFor(deps.codeConnection, record, deps.log);
  const deploys = await storedDeploymentDrift(deps, record);
  const { result, values } = assessWithEchoes(record, issue, project, now, options.echoes, areas, {
    ...deploys,
    ...(docs.length ? { designDocs: docs } : {}),
  });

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
  await syncIssueProperty(deps, saved, issue, project);
  if (!options.echoes) await queueEchoSearch(deps, saved, values);
  if (deps.publish) await publishFinding({ ...deps.publish, now: deps.now, log: deps.log }, saved);
  return applySeverityPolicy(deps, saved, project);
}

/** Repair absent, old-format or stale Jira index properties using the current stored assessment. */
export async function syncIssueProperty(
  deps: Pick<TrackingDeps, 'jira' | 'log'>,
  record: IssueRecord,
  issue: IssueData,
  project: ProjectConfig,
): Promise<void> {
  const next = propertySummary(record.evidence, record.assessment, record.code.events, project);
  const indexed = issue.changeguardProperty;
  if (
    indexed &&
    typeof indexed === 'object' &&
    Object.entries(next).every(
      ([key, value]) =>
        JSON.stringify((indexed as Record<string, unknown>)[key]) === JSON.stringify(value),
    )
  )
    return;
  try {
    await deps.jira.setProperty(issue.id, next);
  } catch (err) {
    // A viewer without edit rights cannot write the property; the next trigger (as the app) will.
    deps.log?.(
      `ChangeGuard ${issue.key}: issue property not written (${err instanceof Error ? err.message : String(err)})`,
    );
  }
}
