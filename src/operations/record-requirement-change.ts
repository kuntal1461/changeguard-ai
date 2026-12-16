/**
 * Issue created/updated (FR-1–FR-6): snapshot the tracked fields, coalesce quick saves, store a
 * new version only when they changed, record evidence when the status moved into an evidence
 * status, then re-assess and store. Runs as the app (trigger); the app's own events are
 * filtered out in the manifest.
 */
import { captureBaseline } from '../core/code/baseline';
import { addEvidence } from '../core/evidence/lifecycle';
import {
  isNewer,
  planHistories,
  type IssueHistory,
  type SignOffStep,
} from '../core/evidence/history';
import type { ChangelogItem } from '../core/evidence/status-map';
import { emptyRecord } from '../core/record';
import { addVersion, shouldCoalesce, UNKNOWN_ACTOR } from '../core/requirement/coalesce';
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

/** Highest id of a history list, if any. */
function maxId(histories: readonly IssueHistory[]): string | undefined {
  return histories.reduce<string | undefined>(
    (best, h) => (isNewer(h.id, best) ? h.id : best),
    undefined,
  );
}

export async function recordRequirementChange(
  deps: TrackingDeps,
  event: IssueEvent,
): Promise<{ record: IssueRecord; outcome: ChangeOutcome }> {
  const global = await ensureSetup(deps);
  // History first, then fields: the fields then hold at least every edit in that history.
  let history: IssueHistory[] | undefined;
  try {
    history = await deps.jira.getChangelog(event.issueId);
  } catch (err) {
    deps.log?.(`ChangeGuard: could not read history for ${event.issueId}: ${String(err)}`);
  }
  const issue = await deps.jira.getIssue(event.issueId, global.acFieldId);
  const project = await deps.config.getProject(issue.projectKey);
  const now = deps.now();
  const stored = await deps.records.load(issue.projectKey, issue.id);
  let record: IssueRecord = {
    ...(stored ??
      emptyRecord({ issueId: issue.id, issueKey: issue.key, projectKey: issue.projectKey })),
    issueKey: issue.key,
  };
  const audit: AuditEntry[] = [];
  let outcome = 'reassessed' as ChangeOutcome;

  // 0. What happened since last time, in Jira's order. With no usable history (first sight,
  //    a record from before history tracking, or a failed read) fall back to this event alone.
  const useHistory = Boolean(stored?.lastHistoryId !== undefined && history);
  const steps: IssueHistory[] = useHistory
    ? history!
    : event.changelog?.items?.length
      ? [
          {
            id: 'event',
            created: now,
            ...(event.actor ? { author: event.actor } : {}),
            items: event.changelog.items,
          },
        ]
      : [];
  const plan = planHistories(steps, {
    ...(useHistory ? { after: stored!.lastHistoryId! } : {}),
    ...(global.acFieldId ? { acFieldId: global.acFieldId } : {}),
    statusMap: project.statusMap,
  });
  const actor = plan.lastEditor ?? event.actor ?? UNKNOWN_ACTOR;
  // A status change ends the quick-save merge window.
  const allowMerge = !plan.statusChanged;

  const addSignOffs = (steps: readonly SignOffStep[]) => {
    for (const step of steps) {
      const version = last(record.versions);
      if (!version) continue;
      const by = step.by ?? event.actor ?? UNKNOWN_ACTOR;
      const evidence: Evidence = {
        id: deps.newId(),
        kind: step.kind,
        by,
        at: step.at,
        version: version.v,
        codeBaseline: captureBaseline(record.code),
        source: `status:${step.to}`,
        state: 'valid',
      };
      record = { ...record, evidence: addEvidence(record.evidence, evidence, now) };
      audit.push({
        at: now,
        type: 'evidence',
        by,
        detail: `${roleLabel(step.kind)} sign-off recorded on v${version.v} (status: ${step.to})`,
      });
      if (outcome === 'reassessed') outcome = 'evidence-only';
    }
  };

  // 1. Sign-offs that were followed by an edit go on the version we had *before* that edit;
  //    the issue's current text already holds the later edit.
  const before = record.versions.length ? plan.signOffs.filter((s) => s.editedAfter) : [];
  addSignOffs(before);

  // 2. Requirement version (new, coalesced, or none).
  const latest = last(record.versions);
  const snap = snapshot(normaliseFields(issue.tracked), latest?.acItems, AC_MATCH_SIMILARITY);
  const coalesce =
    allowMerge &&
    shouldCoalesce(latest, { by: actor, at: now }, record.evidence, COALESCE_WINDOW_MINUTES);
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
      allowMerge,
    );
    const current = last(versions)!;
    // A sign-off bound in step 1 sits on `latest`, so this save can never merge into it.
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

  // 3. Sign-offs with no later edit go on the current version.
  addSignOffs(plan.signOffs.filter((s) => !before.includes(s)));

  // '0' marks "history read, nothing in it yet", so the next event reads history too.
  const newest = history ? (maxId(history) ?? '0') : undefined;
  if (newest && isNewer(newest, record.lastHistoryId))
    record = { ...record, lastHistoryId: newest };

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
