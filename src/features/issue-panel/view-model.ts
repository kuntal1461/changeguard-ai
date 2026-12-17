/**
 * Issue record → what the panel shows (T-0801, T-0802). Pure, so every state can be tested
 * from the fixtures before any UI exists. All words come from shared/copy.ts.
 */
import { diffVersions } from '../../core/requirement/diff';
import { coveredSince, coveredVersion } from '../../core/evidence/lifecycle';
import { roleLabel } from '../../core/summary/property-summary';
import type { Band, CodeBaseline, Evidence, IssueRecord, RuleHit, Version } from '../../core/types';
import { copy } from '../../shared/copy';
import { buildTimeline, type TimelineInput, type TimelineModel } from './timeline-model';

const short = (sha: string) => sha.slice(0, 7);

// ---------------------------------------------------------------- headline (T-0802)

export type HeadlineTone = 'green' | 'amber' | 'red' | 'grey';

export interface Headline {
  state: 'current' | 'stale' | 'not-approved';
  tone: HeadlineTone;
  title: string;
  /** Current: one line per sign-off. Stale: one cause sentence per stale sign-off. */
  lines: string[];
  /** People to show with each line (current state), same order as `lines`. */
  people?: string[];
  /** Stale only: "Risk 94 (Critical)". */
  risk?: string;
}

function codeRef(b: CodeBaseline): string | null {
  const pr = b.prs[0];
  if (pr) return copy.headline.prAt(pr.id, short(pr.headSha));
  const sha = b.shas[0];
  return sha ? copy.headline.codeAt(short(sha)) : null;
}

function causeSentence(e: Evidence, record: IssueRecord, latest: Version | undefined): string {
  const role = roleLabel(e.kind);
  if (e.state === 'possibly-stale') return copy.headline.checkCause(role, coveredVersion(e));
  if (e.staleCause === 'code') {
    const since = coveredSince(e);
    const after = record.code.events.filter((c) => c.class === 'material' && c.at > since);
    const commits = [...new Set(after.map((c) => short(c.sha)))];
    if (!commits.length && e.staleSince?.sha) commits.push(short(e.staleSince.sha));
    const files = [...new Set(after.flatMap((c) => c.files ?? []))];
    return copy.headline.codeCause(role, commits, files);
  }
  if (e.staleCause === 'design') return copy.headline.designCause(role);
  return copy.headline.requirementCause(
    role,
    coveredVersion(e),
    latest?.v ?? coveredVersion(e),
    latest?.reason,
  );
}

const SEVERE: readonly Band[] = ['High', 'Critical'];

export function headlineFor(record: IssueRecord): Headline {
  const live = record.evidence.filter((e) => e.state !== 'superseded');
  const latest = record.versions[record.versions.length - 1];

  if (live.length === 0) {
    return {
      state: 'not-approved',
      tone: 'grey',
      title: copy.headline.notApprovedTitle,
      lines: [copy.headline.notApprovedBody],
    };
  }

  const stale = live.filter((e) => e.state === 'stale');
  const check = live.filter((e) => e.state === 'possibly-stale');
  if (stale.length || check.length) {
    const roles = (list: Evidence[]) => [...new Set(list.map((e) => roleLabel(e.kind)))];
    const band = record.assessment?.band ?? 'Low';
    return {
      state: 'stale',
      tone: stale.length && SEVERE.includes(band) ? 'red' : 'amber',
      title: stale.length
        ? copy.headline.staleTitle(roles(stale))
        : copy.headline.checkTitle(roles(check)),
      lines: [...stale, ...check].map((e) => causeSentence(e, record, latest)),
      risk: copy.panel.riskLine(record.assessment?.score ?? 0, band),
    };
  }

  return {
    state: 'current',
    tone: 'green',
    title: copy.headline.currentTitle,
    lines: live.map((e) =>
      copy.headline.signOffLine(roleLabel(e.kind), e.version, codeRef(e.codeBaseline)),
    ),
    people: live.map((e) => e.by),
  };
}

// ---------------------------------------------------------------- timeline

export function timelineInput(record: IssueRecord): TimelineInput {
  return {
    versions: record.versions.map((v) => ({ v: v.v, at: v.capturedAt })),
    codeEvents: record.code.events.map((c) => ({
      sha: c.sha,
      at: c.at,
      label: c.type === 'push' ? copy.codeEvent.push(c.message) : copy.codeEvent[c.type](c.prId),
      material: c.class === 'material',
    })),
    signOffs: record.evidence.map((e) => {
      const lane =
        e.staleCause === 'code'
          ? 'code'
          : e.staleCause === 'requirement'
            ? 'requirement'
            : undefined;
      const ref = e.codeBaseline.prs[0]?.headSha ?? e.codeBaseline.shas[0];
      return {
        role: roleLabel(e.kind),
        at: e.at,
        version: e.version,
        codeRef: ref ? short(ref) : null,
        stale: e.state === 'stale',
        ...(e.state === 'stale' && lane ? { staleLane: lane } : {}),
      };
    }),
  };
}

// ---------------------------------------------------------------- tabs

export interface FieldChange {
  field: string;
  before: string;
  after: string;
}

export interface PanelTabs {
  whatChanged: { title: string; changes: FieldChange[] } | null;
  code: Array<{
    sha: string;
    at: string;
    label: string;
    files: string[];
    minor: boolean;
    highRisk: boolean;
  }>;
  impact: Array<{ kind: string; action: string; name: string; key?: string }>;
  echoes: Array<{ name: string; value: string; line?: string; key?: string }>;
  risk: { score: number; band: Band; rules: RuleHit[] };
  history: Array<{ at: string; detail: string }>;
}

/** Compare from the version the earliest stale sign-off approved, else the previous version. */
function whatChanged(record: IssueRecord): PanelTabs['whatChanged'] {
  const latest = record.versions[record.versions.length - 1];
  if (!latest || record.versions.length < 2) return null;
  const staleReq = record.evidence.filter(
    (e) => e.state === 'stale' && e.staleCause === 'requirement',
  );
  const fromV = staleReq.length
    ? Math.min(...staleReq.map(coveredVersion))
    : record.versions[record.versions.length - 2]!.v;
  const from = record.versions.find((v) => v.v === fromV);
  if (!from?.fields || !latest.fields || from.v === latest.v) return null;
  const diffs = diffVersions(
    { fields: from.fields, ...(from.acItems ? { acItems: from.acItems } : {}) },
    { fields: latest.fields, ...(latest.acItems ? { acItems: latest.acItems } : {}) },
  );
  return {
    title: copy.tabs.versionRange(from.v, latest.v),
    changes: diffs.map((d) => ({
      field: `${copy.field[d.field] ?? d.field}${d.acId ? ` ${d.acId}` : ''}`,
      before: d.before,
      after: d.after,
    })),
  };
}

export function tabsFor(record: IssueRecord): PanelTabs {
  const a = record.assessment;
  const newestFirst = <T extends { at: string }>(xs: readonly T[]) =>
    [...xs].sort((x, y) => y.at.localeCompare(x.at));
  return {
    whatChanged: whatChanged(record),
    code: newestFirst(record.code.events).map((c) => ({
      sha: short(c.sha),
      at: c.at,
      label: c.type === 'push' ? copy.codeEvent.push(c.message) : copy.codeEvent[c.type](c.prId),
      files: c.files ?? [],
      minor: c.class === 'minor',
      highRisk: c.highRisk,
    })),
    impact: (a?.impact ?? []).map((i) => ({
      kind: i.kind,
      action: i.action,
      name: [i.key, i.title].filter(Boolean).join(' ') || i.path || i.pageId || '',
      ...(i.key ? { key: i.key } : {}),
    })),
    echoes: (a?.echoes ?? []).map((e) => ({
      name: e.key ?? e.title ?? e.pageId ?? '',
      value: e.value,
      ...(e.line ? { line: e.line } : {}),
      ...(e.key ? { key: e.key } : {}),
    })),
    risk: { score: a?.score ?? 0, band: a?.band ?? 'Low', rules: a?.rules ?? [] },
    history: newestFirst(record.audit).map((h) => ({ at: h.at, detail: h.detail })),
  };
}

// ---------------------------------------------------------------- the whole panel

export interface PanelView {
  issueKey: string;
  version: { v: number; at: string; saves: number };
  headline: Headline;
  timeline: TimelineModel;
  tabs: PanelTabs;
  /** Linked items left out because the user cannot see them. */
  hidden: number;
}

export function panelView(record: IssueRecord, hidden = 0): PanelView {
  const latest = record.versions[record.versions.length - 1];
  return {
    issueKey: record.issueKey,
    version: {
      v: latest?.v ?? 0,
      at: latest?.capturedAt ?? '',
      saves: latest?.coalescedSaves ?? 0,
    },
    headline: headlineFor(record),
    timeline: buildTimeline(timelineInput(record)),
    tabs: tabsFor(record),
    hidden,
  };
}
