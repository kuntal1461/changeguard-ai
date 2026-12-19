/**
 * Panel open (T-0207, FR-1 for old issues): record an issue seen for the first time, catch up
 * when the stored version is behind the issue (a missed event), then return what the panel shows.
 */
import { snapshot } from '../core/requirement/snapshot';
import { normaliseFields } from '../core/requirement/normalise';
import { roleLabel } from '../core/summary/property-summary';
import type { Band, IsoTime, IssueRecord, RuleHit } from '../core/types';
import { AC_MATCH_SIMILARITY } from '../shared/config/defaults';
import type { TrackingDeps } from './deps';
import { crossCheckWithGraph } from './graph-cross-check';
import { recordRequirementChange } from './record-requirement-change';
import { likelyAreasFor } from './code-connection';
import { refreshIssue, syncIssueProperty } from './refresh-issue';
import { ensureSetup, readTrackedIssue, rememberProject } from './setup';
import { designDocsSafely } from './sync-design-docs';

export interface PanelStatus {
  issueKey: string;
  version: number;
  firstSeenAt: IsoTime;
  versionAt: IsoTime;
  savesMerged: number;
  score: number;
  band: Band;
  staleRoles: string[];
  rules: RuleHit[];
  signOffs: Array<{ role: string; version: number; state: string }>;
}

export function panelStatus(record: IssueRecord): PanelStatus {
  const first = record.versions[0];
  const latest = record.versions[record.versions.length - 1];
  const live = record.evidence.filter((e) => e.state !== 'superseded');
  return {
    issueKey: record.issueKey,
    version: latest?.v ?? 0,
    firstSeenAt: first?.capturedAt ?? '',
    versionAt: latest?.capturedAt ?? '',
    savesMerged: latest?.coalescedSaves ?? 0,
    score: record.assessment?.score ?? 0,
    band: record.assessment?.band ?? 'Low',
    staleRoles: [...new Set(live.filter((e) => e.state === 'stale').map((e) => roleLabel(e.kind)))],
    rules: record.assessment?.rules ?? [],
    signOffs: live.map((e) => ({ role: roleLabel(e.kind), version: e.version, state: e.state })),
  };
}

/**
 * The issue's record, brought up to date: recorded on first sight, caught up when an edit was
 * missed, assessed when it never was, and cross-checked with Teamwork Graph when available. Shared by the panel status and the change impact.
 */
export async function currentRecord(deps: TrackingDeps, issueId: string): Promise<IssueRecord> {
  const global = await ensureSetup(deps);
  const { issue, project } = await readTrackedIssue(deps, global, issueId);
  // Self-heal: a project whose issues are open in the panel is tracked for code links too.
  await rememberProject(deps, global, issue.projectKey);
  let record = await deps.records.load(issue.projectKey, issue.id);
  const latest = record?.versions[record.versions.length - 1];
  const current = snapshot(normaliseFields(issue.tracked), latest?.acItems, AC_MATCH_SIMILARITY);

  if (!record || !latest || latest.hash !== current.hash) {
    record = (await recordRequirementChange(deps, { issueId })).record;
  } else {
    // A design page edit sends no Jira event: check linked design docs on open (T-1202).
    const design = deps.design
      ? await designDocsSafely(deps, issue.id, record.code.events)
      : undefined;
    // The component-to-code map learns from other issues' commits, which send this issue no
    // event: re-assess when its likely code areas changed since the stored assessment (T-1303).
    const areas = await likelyAreasFor(deps.codeConnection, record, deps.log);
    const storedAreas = (record.assessment?.impact ?? [])
      .filter((i) => i.kind === 'file' && i.action === 'Check' && i.pr === undefined)
      .map((i) => i.path);
    const areasChanged = areas.join('\n') !== storedAreas.join('\n');
    if (!record.assessment || design?.changed || areasChanged)
      record = await refreshIssue(deps, record, issue, project, [], {
        ...(design ? { designDocs: design.docs } : {}),
      });
    else await syncIssueProperty(deps, record, issue, project);
  }
  // Teamwork Graph cross-check (T-0408): only on user paths that set deps.graph.
  return crossCheckWithGraph(deps, record, issue);
}

export async function openIssue(deps: TrackingDeps, issueId: string): Promise<PanelStatus> {
  return panelStatus(await currentRecord(deps, issueId));
}
