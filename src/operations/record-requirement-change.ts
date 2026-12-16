/**
 * Issue created/updated (FR-1–FR-6): snapshot the tracked fields, coalesce quick saves, store a
 * new version only when they changed, record evidence when the status moved into an evidence
 * status, then re-assess and store. Runs as the app (trigger); the app's own events are
 * filtered out in the manifest.
 */
import { captureBaseline } from '../core/code/baseline';
import { addEvidence } from '../core/evidence/lifecycle';
import { evidenceKindFor, statusTransition, type ChangelogItem } from '../core/evidence/status-map';
import { emptyRecord } from '../core/record';
import { addVersion, shouldCoalesce } from '../core/requirement/coalesce';
import { classifyAll } from '../core/requirement/classify';
import { diffVersions } from '../core/requirement/diff';
import { normaliseFields } from '../core/requirement/normalise';
import { snapshot, versionFor } from '../core/requirement/snapshot';
import { roleLabel } from '../core/summary/property-summary';
import type { AccountId, AuditEntry, Evidence, IssueRecord, Version } from '../core/types';
import {
  AC_MATCH_SIMILARITY,
  CLASSIFY_CONFIG,
  COALESCE_WINDOW_MINUTES,
} from '../shared/config/defaults';
import type { TrackingDeps } from './deps';
import { refreshIssue } from './refresh-issue';
import { ensureSetup } from './setup';

export interface IssueEvent {
  issueId: string;
  actor?: AccountId;
  changelog?: { items?: readonly ChangelogItem[] };
}

export type ChangeOutcome =
  'first-version' | 'new-version' | 'coalesced' | 'evidence-only' | 'reassessed';

const last = <T>(list: readonly T[]) => list[list.length - 1];

export async function recordRequirementChange(
  deps: TrackingDeps,
  event: IssueEvent,
): Promise<{ record: IssueRecord; outcome: ChangeOutcome }> {
  const global = await ensureSetup(deps);
  const issue = await deps.jira.getIssue(event.issueId, global.acFieldId);
  const project = await deps.config.getProject(issue.projectKey);
  const now = deps.now();
  const actor = event.actor ?? 'unknown';
  const stored = await deps.records.load(issue.projectKey, issue.id);
  let record: IssueRecord = {
    ...(stored ??
      emptyRecord({ issueId: issue.id, issueKey: issue.key, projectKey: issue.projectKey })),
    issueKey: issue.key,
  };
  const audit: AuditEntry[] = [];
  let outcome: ChangeOutcome = 'reassessed';

  // 1. Requirement version (new, coalesced, or none).
  const latest = last(record.versions);
  const snap = snapshot(normaliseFields(issue.tracked), latest?.acItems, AC_MATCH_SIMILARITY);
  const coalesce = shouldCoalesce(
    latest,
    { by: actor, at: now },
    record.evidence,
    COALESCE_WINDOW_MINUTES,
  );
  const evidenced = new Set(record.evidence.map((e) => e.version));
  const diffBase: Version | undefined =
    [...record.versions].reverse().find((v) => evidenced.has(v.v)) ??
    (coalesce ? record.versions[record.versions.length - 2] : latest);
  const diff = diffBase?.fields
    ? classifyAll(
        diffVersions(
          { fields: diffBase.fields, ...(diffBase.acItems ? { acItems: diffBase.acItems } : {}) },
          snap,
        ),
        CLASSIFY_CONFIG,
      )
    : [];
  const candidate = versionFor(latest, snap, { capturedAt: now, by: actor }, diff);
  if (candidate) {
    const versions = addVersion(
      record.versions,
      candidate,
      record.evidence,
      COALESCE_WINDOW_MINUTES,
    );
    const current = last(versions)!;
    outcome = !latest ? 'first-version' : coalesce ? 'coalesced' : 'new-version';
    audit.push({
      at: now,
      type: 'version',
      by: actor,
      detail:
        outcome === 'first-version'
          ? `v1 first seen`
          : outcome === 'coalesced'
            ? `v${current.v} updated (${current.coalescedSaves} saves merged)`
            : `v${current.v} recorded`,
    });
    record = { ...record, versions };
  }

  // 2. Evidence when the status moved into an evidence status.
  const transition = statusTransition(event.changelog);
  const kind = transition && evidenceKindFor(transition.to, project.statusMap);
  const currentVersion = last(record.versions);
  if (transition && kind && currentVersion) {
    const evidence: Evidence = {
      id: deps.newId(),
      kind,
      by: actor,
      at: now,
      version: currentVersion.v,
      codeBaseline: captureBaseline(record.code),
      source: `status:${transition.to}`,
      state: 'valid',
    };
    record = { ...record, evidence: addEvidence(record.evidence, evidence, now) };
    audit.push({
      at: now,
      type: 'evidence',
      by: actor,
      detail: `${roleLabel(kind)} sign-off recorded on v${currentVersion.v} (status: ${transition.to})`,
    });
    if (outcome === 'reassessed') outcome = 'evidence-only';
  }

  const saved = await refreshIssue(deps, record, issue, project, audit);
  if (!global.projectKeys?.includes(issue.projectKey)) {
    const latestGlobal = (await deps.config.getGlobal()) ?? global;
    await deps.config.setGlobal({
      ...latestGlobal,
      projectKeys: [...(latestGlobal.projectKeys ?? []), issue.projectKey],
    });
  }
  deps.log?.(
    `ChangeGuard ${issue.key}: ${outcome}, v${last(saved.versions)?.v ?? 0}, risk ${saved.assessment?.score ?? 0}`,
  );
  return { record: saved, outcome };
}
