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
import { propagateEpicChange } from './propagate-epic-change';
import { refreshIssue } from './refresh-issue';
import { ensureSetup, rememberProject } from './setup';

export interface IssueEvent {
  issueId: string;
  actor?: AccountId;
  /** The event's own changelog; `id` is its Jira history id. */
  changelog?: { id?: string; items?: readonly ChangelogItem[] };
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
  let historyError: unknown;
  try {
    history = await deps.jira.getChangelog(event.issueId);
  } catch (err) {
    historyError = err;
    deps.log?.(`ChangeGuard: could not read history for ${event.issueId}: ${String(err)}`);
  }
  const issue = await deps.jira.getIssue(event.issueId, global.acFieldId);
  const project = await deps.config.getProject(issue.projectKey);
  const now = deps.now();
  const stored = await deps.records.load(issue.projectKey, issue.id);
  // Once we track history, a failed read must not fall back (it would replay or skip entries):
  // throw so the trigger is retried.
  if (historyError !== undefined && stored?.lastHistoryId !== undefined) throw historyError;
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
  const eventHistoryId = event.changelog?.id !== undefined ? String(event.changelog.id) : undefined;
  const steps: IssueHistory[] = useHistory
    ? history!
    : event.changelog?.items?.length
      ? [
          {
            id: eventHistoryId ?? 'event',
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
  // The fields may already hold an edit made after the history we read (it landed between the
  // two reads). Then every sign-off in this batch counts as edited after: errs towards stale.
  if (useHistory && plan.signOffs.length) {
    const recheck = await deps.jira.getChangelog(event.issueId);
    const [first, second] = [maxId(history!), maxId(recheck)];
    if (second && isNewer(second, first)) for (const s of plan.signOffs) s.editedAfter = true;
  }
  const actor = plan.lastEditor ?? event.actor ?? UNKNOWN_ACTOR;
  // A status change ends the quick-save merge window.
  const allowMerge = !plan.statusChanged;

  const addSignOffs = (steps: readonly SignOffStep[]) => {
    for (const step of steps) {
      const version = last(record.versions);
      if (!version) continue;
      // Each history entry gives at most one sign-off (replays and races add nothing).
      if (step.historyId !== 'event' && record.evidence.some((e) => e.historyId === step.historyId))
        continue;
      // In a batch the event's actor belongs to another entry, so only trust it for its own.
      const by = step.by ?? (useHistory ? UNKNOWN_ACTOR : (event.actor ?? UNKNOWN_ACTOR));
      const evidence: Evidence = {
        id: deps.newId(),
        ...(step.historyId !== 'event' ? { historyId: step.historyId } : {}),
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

  // High-water mark: only as far as we actually handled. On the history path that is all of
  // it ('0' = read, nothing yet). On the fallback path it is the event's own entry, so entries
  // queued behind it are still read later; with no event entry (panel, webhook) it stays unset.
  const newest = useHistory
    ? (maxId(history!) ?? '0')
    : history && !history.length
      ? '0'
      : eventHistoryId;
  if (newest && isNewer(newest, record.lastHistoryId))
    record = { ...record, lastHistoryId: newest };

  const saved = await refreshIssue(deps, record, issue, project, audit);
  await rememberProject(deps, global, issue.projectKey);
  // 4. An epic's material change makes its children's sign-offs "possibly stale" (T-0506).
  if (deps.hierarchy && (outcome === 'new-version' || outcome === 'coalesced')) {
    try {
      await propagateEpicChange(
        { search: deps.hierarchy.search, records: deps.records, now: deps.now, log: deps.log },
        saved,
        issue.issueType,
      );
    } catch (err) {
      deps.log?.(`ChangeGuard ${issue.key}: children not checked (${String(err)})`);
    }
  }
  deps.log?.(
    `ChangeGuard ${issue.key}: ${outcome}, v${last(saved.versions)?.v ?? 0}, risk ${saved.assessment?.score ?? 0}`,
  );
  return { record: saved, outcome };
}
