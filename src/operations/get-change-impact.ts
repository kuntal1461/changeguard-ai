/**
 * What changed for one issue, as the viewing user may see it (T-0801, FR-17). Brings the record
 * up to date (openIssue's catch-up), then removes impact items and echoes that point at issues
 * the user cannot open. The panel, Rovo and MCP all read the issue through here.
 * `getChangeImpactReport` is the same read as citable plain data for Rovo and MCP (T-1401).
 */
import type { JiraProjectsPort } from '../adapters/jira/projects';
import type { IssueVisibilityPort } from '../adapters/jira/visibility';
import type { TeamToTell } from '../core/impact/owning-teams';
import type { Assessment, Echo, ImpactItem, IssueRecord } from '../core/types';
import {
  changeCitations,
  codeEventCitation,
  issueRef,
  issueState,
  latestVersion,
  materialCodeAfterStale,
  oldestStaleVersion,
  signOffCitations,
  textChangesSince,
} from './citations';
import type { TrackingDeps } from './deps';
import { currentRecord } from './open-issue';
import { owningTeams } from './owning-teams';

export interface ChangeImpactDeps extends TrackingDeps {
  /** Must act as the viewing user (asUser). */
  visibility: IssueVisibilityPort;
  /** Project key → id as the user, for Teamwork Graph teams (T-1501). Optional. */
  projects?: JiraProjectsPort;
}

export interface ChangeImpact {
  /** The record, with only the impact items and echoes the user can see. */
  record: IssueRecord;
  /** How many items were left out because the user cannot see them. */
  hidden: number;
  /** Teams that own the issue and the items the user can see (T-1501); empty when unavailable. */
  teams?: TeamToTell[];
}

/** Issue keys the assessment points at (impact items and issue echoes). */
export function linkedKeys(assessment: Assessment | undefined): string[] {
  if (!assessment) return [];
  const keys = [
    ...assessment.impact.flatMap((i) => (i.key ? [i.key] : [])),
    ...assessment.echoes.flatMap((e) => (e.kind === 'issue' && e.key ? [e.key] : [])),
  ];
  return [...new Set(keys.map((k) => k.toUpperCase()))];
}

/** Keep only what the user can see. Items without an issue key (files, pages) stay. Pure. */
export function withoutHidden(record: IssueRecord, visible: ReadonlySet<string>): ChangeImpact {
  const a = record.assessment;
  if (!a) return { record, hidden: 0 };
  const canSee = (key: string | undefined) => key === undefined || visible.has(key.toUpperCase());
  const impact = a.impact.filter((i) => canSee(i.key));
  const echoes = a.echoes.filter((e) => e.kind !== 'issue' || canSee(e.key));
  const hidden = a.impact.length - impact.length + (a.echoes.length - echoes.length);
  return { record: { ...record, assessment: { ...a, impact, echoes } }, hidden };
}

export async function getChangeImpact(
  deps: ChangeImpactDeps,
  issueId: string,
): Promise<ChangeImpact> {
  const record = await currentRecord(deps, issueId);
  const keys = linkedKeys(record.assessment);
  let visible = new Set<string>();
  if (keys.length) {
    try {
      visible = await deps.visibility.visibleKeys(keys);
    } catch (err) {
      // Fail closed: when Jira cannot say what the user may see, show no linked issues.
      deps.log?.(
        `ChangeGuard ${record.issueKey}: visibility check failed (${err instanceof Error ? err.message : String(err)})`,
      );
    }
  }
  const impact = withoutHidden(record, visible);
  const teams = await owningTeams(deps, impact.record);
  return teams.length ? { ...impact, teams } : impact;
}

// ---------------------------------------------------------------- agent view (Rovo, MCP)

/** One impact item, as the agent cites it. */
export function impactCitation(i: ImpactItem, siteUrl?: string) {
  return {
    action: i.action,
    kind: i.kind,
    ...(i.key ? issueRef(i.key, siteUrl) : {}),
    ...(i.title ? { title: i.title } : {}),
    ...(i.path ? { path: i.path } : {}),
    ...(i.pageId ? { pageId: i.pageId } : {}),
    ...(i.pr !== undefined ? { pullRequest: i.pr } : {}),
    ...(i.covers?.length ? { covers: i.covers } : {}),
  };
}

/** One echo (an issue or page that still has a removed value), as the agent cites it. */
export function echoCitation(e: Echo, siteUrl?: string) {
  return {
    kind: e.kind,
    ...(e.key ? issueRef(e.key, siteUrl) : {}),
    ...(e.title ? { title: e.title } : {}),
    ...(e.pageId ? { pageId: e.pageId } : {}),
    stillMentions: e.value,
    ...(e.line ? { line: e.line } : {}),
  };
}

/** The change impact as plain data with citations (issue keys, versions, commits, rule ids). Pure. */
export function changeImpactReport({ record, hidden, teams }: ChangeImpact, siteUrl?: string) {
  const a = record.assessment;
  const latest = latestVersion(record);
  const since = oldestStaleVersion(record);
  return {
    issue: issueRef(record.issueKey, siteUrl),
    state: issueState(record),
    currentVersion: latest?.v ?? 0,
    ...(latest
      ? {
          latestChange: {
            version: latest.v,
            at: latest.capturedAt,
            by: latest.by,
            ...(latest.reason ? { reason: latest.reason } : {}),
            changes: changeCitations(latest.diffFromPrevious),
          },
        }
      : {}),
    signOffs: signOffCitations(record),
    ...(since !== undefined
      ? {
          requirementChangesSinceSignOff: {
            fromVersion: since,
            changes: textChangesSince(record, since) ?? [],
          },
        }
      : {}),
    codeAfterSignOff: materialCodeAfterStale(record).map(codeEventCitation),
    risk: a
      ? { score: a.score, band: a.band, drift: a.drift, rules: a.rules.map((r) => ({ ...r })) }
      : { score: 0, band: 'Low' as const, drift: [], rules: [] },
    impact: (a?.impact ?? []).map((i) => impactCitation(i, siteUrl)),
    echoes: (a?.echoes ?? []).map((e) => echoCitation(e, siteUrl)),
    hiddenItems: hidden,
    ...(teams?.length
      ? {
          teamsToTell: teams.map((t) => ({
            team: t.name,
            ...(t.url ? { url: t.url } : {}),
            owns: t.items.map((k) => issueRef(k, siteUrl)),
          })),
        }
      : {}),
    ...(a ? { checkedAt: a.computedAt } : {}),
  };
}

export type ChangeImpactReport = ReturnType<typeof changeImpactReport>;

/** getChangeImpact for an agent: by issue key, as the user, returned as citable data. */
export async function getChangeImpactReport(
  deps: ChangeImpactDeps,
  input: { issueKey: string; siteUrl?: string },
): Promise<ChangeImpactReport> {
  return changeImpactReport(await getChangeImpact(deps, input.issueKey), input.siteUrl);
}
