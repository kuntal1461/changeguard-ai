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
import { copy } from '../shared/copy';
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

/** Keep only what the user can see. Preserve the computed score while hiding restricted citations. Pure. */
export function withoutHidden(
  record: IssueRecord,
  visible: ReadonlySet<string>,
  visiblePages?: ReadonlySet<string>,
  hiddenDesign = false,
): ChangeImpact {
  const a = record.assessment;
  if (!a) return { record, hidden: 0 };
  const canSee = (key: string | undefined) => key === undefined || visible.has(key.toUpperCase());
  const canSeePage = (pageId: string | undefined) =>
    !visiblePages || (pageId !== undefined && visiblePages.has(pageId));
  const impact = a.impact.filter(
    (i) => canSee(i.key) && (!(i.kind === 'page' || i.pageId) || canSeePage(i.pageId)),
  );
  const echoes = a.echoes.filter((e) => (e.kind === 'page' ? canSeePage(e.pageId) : canSee(e.key)));
  const hidden = a.impact.length - impact.length + (a.echoes.length - echoes.length);
  const hiddenTests = a.impact.some((i) => i.kind === 'test' && !canSee(i.key));
  const hiddenEchoes = echoes.length < a.echoes.length;
  const rules = a.rules.map((r) => {
    if (r.id === 'R7' && hiddenTests) return { ...r, reason: copy.tabs.hiddenTestRisk };
    if (r.id === 'R11' && hiddenEchoes) return { ...r, reason: copy.tabs.hiddenEchoRisk };
    if (r.id === 'R16' && hiddenDesign) return { ...r, reason: copy.tabs.hiddenDesignRisk };
    return r;
  });
  return { record: { ...record, assessment: { ...a, impact, echoes, rules } }, hidden };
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
  let visiblePages: Set<string> | undefined;
  let hiddenDesign = false;
  if (deps.design) {
    // Production paths have a user-scoped Confluence adapter. Recheck stored page references
    // at read time, including design pages named in R16 even if they aren't in the impact list.
    const allPageIds = new Set([
      ...(record.assessment?.impact ?? []).flatMap((i) => (i.pageId ? [i.pageId] : [])),
      ...(record.assessment?.echoes ?? []).flatMap((e) => (e.pageId ? [e.pageId] : [])),
    ]);
    const designIds: string[] = [];
    if (record.assessment?.rules.some((r) => r.id === 'R16')) {
      try {
        const docs = await deps.design.store.load(record.issueId);
        designIds.push(...docs.flatMap((d) => (d.kind === 'page' ? [d.ref] : [])));
        designIds.forEach((id) => allPageIds.add(id));
      } catch {
        hiddenDesign = true;
      }
    }
    visiblePages = new Set(
      (
        await Promise.all(
          [...allPageIds].map(async (id) => {
            try {
              return (await deps.design?.pages?.getPage(id)) ? id : undefined;
            } catch {
              return undefined;
            }
          }),
        )
      ).filter((id): id is string => id !== undefined),
    );
    hiddenDesign ||= designIds.some((id) => !visiblePages!.has(id));
  }
  const impact = withoutHidden(record, visible, visiblePages, hiddenDesign);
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
  const changes = since === undefined ? undefined : textChangesSince(record, since);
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
            ...(changes ? { changes } : { textNoLongerStored: true }),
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
