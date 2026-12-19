/**
 * Issue record → what the panel shows (T-0801, T-0802). Pure, so every state can be tested
 * from the fixtures before any UI exists. All words come from shared/copy.ts.
 */
import type { TeamToTell } from '../../core/impact/owning-teams';
import { classifyChange } from '../../core/requirement/classify';
import { diffVersions, type TextDiff } from '../../core/requirement/diff';
import { writtenNumberPairs } from '../../core/requirement/numbers';
import { UNKNOWN_ACTOR } from '../../core/requirement/coalesce';
import { coveredSince, coveredVersion } from '../../core/evidence/lifecycle';
import { shaMatch } from '../../core/code/sha';
import { roleLabel } from '../../core/summary/property-summary';
import type {
  AccountId,
  Band,
  CodeBaseline,
  Evidence,
  ImpactItem,
  ImpactKind,
  IssueRecord,
  RuleHit,
  Version,
} from '../../core/types';
import type { RuleFeedback } from '../../adapters/storage/rule-feedback';
import { testsToRetest } from '../../operations/create-remediation-tasks';
import {
  dismissible,
  undoableDismissal,
  undoableReapproval,
} from '../../operations/review-decisions';
import { undoableFeedback } from '../../operations/rule-feedback';
import type { ViewerPrefs } from '../../operations/panel-preferences';
import { readyMadeFilters, type FilterId } from '../../operations/saved-filters';
import { SIGN_OFF_ROLES, type SignOffRole } from '../../operations/sign-off-version';
import { CLASSIFY_CONFIG } from '../../shared/config/defaults';
import { copy } from '../../shared/copy';
import { roleView, type RoleView } from './role';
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
  if (e.state === 'possibly-stale')
    return e.staleCause === 'design'
      ? copy.headline.checkDesignCause(role, coveredVersion(e))
      : copy.headline.checkCause(role, coveredVersion(e));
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
        ...(e.state === 'possibly-stale' ? { check: true } : {}),
      };
    }),
  };
}

// ---------------------------------------------------------------- What changed (FR-19)

export interface FieldChange {
  field: string;
  before: string;
  after: string;
  /** Words taken out and put in, for the struck-through / highlighted display. */
  removed: string[];
  added: string[];
  /** "Numbers changed: 1,00,000 → 50,000" (as written in the story), when a number changed. */
  numbers?: string;
}

export interface Comparison {
  title: string;
  changes: FieldChange[];
  /** Shown when the two versions have the same tracked text. */
  empty?: string;
}

export interface WhatChangedTab {
  /** Versions whose text is still stored (latest and signed-off ones), oldest first. */
  versions: Array<{ v: number; label: string }>;
  /** Default pair: the version a sign-off approved → the current one. */
  from: number | null;
  to: number | null;
  /** Every earlier → later pair the picker can choose, keyed "from-to". */
  comparisons: Record<string, Comparison>;
  /** Empty state when there is nothing to compare. */
  empty: string | null;
}

/** At most this many versions in the picker (the default pair is always kept). */
const PICKER_VERSIONS = 6;

export const comparisonKey = (from: number, to: number) => `${from}-${to}`;

const words = (d: TextDiff, op: 'removed' | 'added'): string[] => {
  const out: string[] = [];
  for (const l of d.lines) {
    if (l.op === 'changed') {
      for (const s of l.spans) if (s.op === op && s.text.trim()) out.push(s.text.trim());
    } else if (l.op === op) {
      const text =
        op === 'removed' ? (l as { before: string }).before : (l as { after: string }).after;
      if (text.trim()) out.push(text.trim());
    }
  }
  return out;
};

/** Compare two stored versions, per field and per AC item. Pure. */
export function compareVersions(
  record: IssueRecord,
  fromV: number,
  toV: number,
): Comparison | null {
  const from = record.versions.find((v) => v.v === fromV);
  const to = record.versions.find((v) => v.v === toV);
  if (!from?.fields || !to?.fields || fromV >= toV) return null;
  const diffs = diffVersions(
    { fields: from.fields, ...(from.acItems ? { acItems: from.acItems } : {}) },
    { fields: to.fields, ...(to.acItems ? { acItems: to.acItems } : {}) },
  );
  const changes = diffs.map((d): FieldChange => {
    // Same pairs the classifier found, written as the story writes them ("1,00,000 → 50,000").
    const numbers = classifyChange(d, CLASSIFY_CONFIG).numbers?.length
      ? writtenNumberPairs(d.before, d.after)
      : undefined;
    return {
      field: `${copy.field[d.field] ?? d.field}${d.acId ? ` ${d.acId}` : ''}`,
      before: d.before,
      after: d.after,
      removed: words(d, 'removed'),
      added: words(d, 'added'),
      ...(numbers?.length ? { numbers: copy.tabs.numbersChanged(numbers) } : {}),
    };
  });
  return {
    title: copy.tabs.versionRange(fromV, toV),
    changes,
    ...(changes.length ? {} : { empty: copy.tabs.sameText }),
  };
}

/** The version a sign-off approved (the latest stale one first), else the one before now. */
function defaultFrom(
  record: IssueRecord,
  withText: readonly Version[],
  latest: Version,
): number | null {
  const has = (v: number) => withText.some((x) => x.v === v && x.v < latest.v);
  const live = record.evidence.filter((e) => e.state !== 'superseded');
  const staleReq = live
    .filter((e) => e.state !== 'valid' && e.staleCause === 'requirement')
    .map(coveredVersion)
    .filter(has);
  if (staleReq.length) return Math.max(...staleReq);
  const approved = live.map(coveredVersion).filter(has);
  if (approved.length) return Math.max(...approved);
  const earlier = withText.filter((v) => v.v < latest.v);
  return earlier.length ? earlier[earlier.length - 1]!.v : null;
}

export function whatChangedTab(record: IssueRecord): WhatChangedTab {
  const latest = record.versions[record.versions.length - 1];
  const withText = record.versions.filter((v) => v.fields);
  if (!latest || record.versions.length < 2 || !latest.fields) {
    return { versions: [], from: null, to: null, comparisons: {}, empty: copy.tabs.onlyOneVersion };
  }
  const from = defaultFrom(record, withText, latest);
  const picked = withText.filter((v, i) => i >= withText.length - PICKER_VERSIONS || v.v === from);
  const approvedBy = new Map<number, string[]>();
  for (const e of record.evidence.filter((x) => x.state !== 'superseded')) {
    const list = approvedBy.get(e.version) ?? [];
    const role = roleLabel(e.kind);
    if (!list.includes(role)) approvedBy.set(e.version, [...list, role]);
  }
  const versions = picked.map((v) => ({
    v: v.v,
    label: copy.tabs.versionOption(
      v.v,
      v.v === latest.v
        ? copy.tabs.currentTag
        : approvedBy.has(v.v)
          ? copy.tabs.approvedTag(approvedBy.get(v.v)!)
          : undefined,
    ),
  }));
  const comparisons: Record<string, Comparison> = {};
  for (const a of picked)
    for (const b of picked) {
      const c = a.v < b.v ? compareVersions(record, a.v, b.v) : null;
      if (c) comparisons[comparisonKey(a.v, b.v)] = c;
    }
  if (from === null) {
    return { versions, from: null, to: latest.v, comparisons, empty: copy.tabs.onlyOneVersion };
  }
  return { versions, from, to: latest.v, comparisons, empty: null };
}

// ---------------------------------------------------------------- the other tabs

export interface CodeTab {
  prs: Array<{ line: string; files: string[]; url?: string }>;
  events: Array<{
    sha: string;
    at: string;
    label: string;
    author?: string;
    files: string[];
    /** "files not known" when the code host did not say. */
    filesUnknown: boolean;
    minor: boolean;
    highRisk: boolean;
  }>;
}

export interface ImpactGroup {
  kind: ImpactKind;
  label: string;
  /** One line under the label, e.g. why likely code areas are shown. */
  note?: string;
  items: Array<{ action: string; name: string; key?: string }>;
}

export interface PanelTabs {
  whatChanged: WhatChangedTab;
  code: CodeTab;
  impact: ImpactGroup[];
  echoes: Array<{ name: string; value: string; line?: string; key?: string }>;
  risk: { score: number; band: Band; rules: RuleHit[] };
  history: Array<{ at: string; detail: string }>;
}

const IMPACT_ORDER: ImpactKind[] = [
  'test',
  'subtask',
  'child',
  'dependent',
  'page',
  'file',
  'design',
];

function impactGroups(record: IssueRecord): ImpactGroup[] {
  const items = record.assessment?.impact ?? [];
  const toItem = (i: ImpactItem) => ({
    action: i.action,
    name: [i.key, i.title].filter(Boolean).join(' ') || i.path || i.pageId || '',
    ...(i.key ? { key: i.key } : {}),
  });
  return IMPACT_ORDER.flatMap((kind): ImpactGroup[] => {
    const list = items.filter((i) => i.kind === kind);
    if (!list.length) return [];
    if (kind !== 'file')
      return [{ kind, label: copy.tabs.impactKind[kind] ?? kind, items: list.map(toItem) }];
    // Files of linked PRs, then likely code areas (T-1303): file items with no PR, shown only
    // while no code is linked, labelled as a guess.
    const linked = list.filter((i) => i.pr !== undefined);
    const areas = list.filter((i) => i.pr === undefined);
    return [
      ...(linked.length
        ? [{ kind, label: copy.tabs.impactKind.file ?? kind, items: linked.map(toItem) }]
        : []),
      ...(areas.length
        ? [
            {
              kind,
              label: copy.tabs.impactKind['area'] ?? kind,
              note: copy.tabs.likelyAreasNote,
              items: areas.map(toItem),
            },
          ]
        : []),
    ];
  });
}

/** Audit entries plus each version's reason (when no entry already says it), newest first. */
function history(record: IssueRecord): PanelTabs['history'] {
  const entries = record.audit.map((h) => ({ at: h.at, detail: h.detail }));
  const said = new Set(entries.map((e) => e.detail));
  for (const v of record.versions) {
    if (!v.reason) continue;
    const detail = copy.tabs.reasonEntry(v.v, v.reason);
    if (!said.has(detail)) entries.push({ at: v.capturedAt, detail });
  }
  return entries.sort((x, y) => y.at.localeCompare(x.at));
}

export function tabsFor(record: IssueRecord): PanelTabs {
  const a = record.assessment;
  const newestFirst = <T extends { at: string }>(xs: readonly T[]) =>
    [...xs].sort((x, y) => y.at.localeCompare(x.at));
  return {
    whatChanged: whatChangedTab(record),
    code: {
      prs: record.code.prs.map((pr) => ({
        line: copy.tabs.prLine(pr.id, pr.title, pr.state),
        files: pr.files ?? [],
        ...(pr.url ? { url: pr.url } : {}),
      })),
      events: newestFirst(record.code.events).map((raw) => {
        // a PR event without files takes them from another event of the same commit
        const c =
          raw.files !== undefined
            ? raw
            : (record.code.events.find((o) => o.files !== undefined && shaMatch(o.sha, raw.sha)) ??
              raw);
        return {
          sha: short(raw.sha),
          at: raw.at,
          label:
            raw.type === 'push'
              ? copy.codeEvent.push(raw.message)
              : copy.codeEvent[raw.type](raw.prId),
          ...(raw.author ? { author: raw.author } : {}),
          files: c.files ?? [],
          filesUnknown: c.files === undefined,
          minor: c.class === 'minor',
          highRisk: c.highRisk,
        };
      }),
    },
    impact: impactGroups(record),
    echoes: (a?.echoes ?? []).map((e) => ({
      name: e.key ?? e.title ?? e.pageId ?? '',
      value: e.value,
      ...(e.line ? { line: e.line } : {}),
      ...(e.key ? { key: e.key } : {}),
    })),
    risk: { score: a?.score ?? 0, band: a?.band ?? 'Low', rules: a?.rules ?? [] },
    history: history(record),
  };
}

// ---------------------------------------------------------------- sign-off button (T-0503)

export interface SignOffControl {
  /** "Sign off this version" or "Re-approve current state". */
  label: string;
  roles: Array<{ value: SignOffRole; label: string }>;
  defaultRole: SignOffRole;
}

/** Allow every role to sign off the current state, including after another role has approved. */
export function signOffControl(headline: Headline, record: IssueRecord): SignOffControl {
  const roles = SIGN_OFF_ROLES.map((value) => ({ value, label: roleLabel(value) }));
  const staleKind = record.evidence.find(
    (e) =>
      (e.state === 'stale' || e.state === 'possibly-stale') &&
      (SIGN_OFF_ROLES as readonly string[]).includes(e.kind),
  )?.kind as SignOffRole | undefined;
  return {
    label: headline.state === 'stale' ? copy.signOff.reapprove : copy.signOff.button,
    roles,
    defaultRole: staleKind ?? 'qa',
  };
}

// ---------------------------------------------------------------- nudges (T-0805, FR-18)

export interface Nudge {
  kind: 'editor' | 'committer';
  text: string;
  /** Roles whose sign-off went stale; they get the comment. */
  roles: string[];
  /** Notify button text. */
  action: string;
  /** Editor only: the version the reason is for, and the reason saved so far. */
  version?: number;
  reason?: string;
}

/** Editor: the viewer made the current version that made a sign-off stale. Committer: the viewer
 * pushed code after a sign-off that is now stale because of code. Pure. */
export function nudgeFor(record: IssueRecord, viewer?: AccountId): Nudge | null {
  if (!viewer || viewer === UNKNOWN_ACTOR) return null;
  const stale = record.evidence.filter((e) => e.state === 'stale');
  const latest = record.versions[record.versions.length - 1];
  const roles = (list: Evidence[]) => [...new Set(list.map((e) => roleLabel(e.kind)))];

  const byReq = stale.filter((e) => e.staleCause === 'requirement');
  if (latest && latest.by === viewer && byReq.length) {
    const r = roles(byReq);
    return {
      kind: 'editor',
      text: copy.nudge.editor(r, Math.min(...byReq.map(coveredVersion))),
      roles: r,
      action: copy.nudge.notify(r),
      version: latest.v,
      ...(latest.reason ? { reason: latest.reason } : {}),
    };
  }

  const byCode = stale.filter((e) => e.staleCause === 'code');
  if (byCode.length) {
    const since = Math.min(...byCode.map((e) => Date.parse(coveredSince(e))));
    const mine = record.code.events
      .filter((c) => c.author === viewer && c.class === 'material' && Date.parse(c.at) > since)
      .sort((x, y) => y.at.localeCompare(x.at))[0];
    if (mine) {
      const r = roles(byCode);
      return {
        kind: 'committer',
        text: copy.nudge.committer(short(mine.sha), r),
        roles: r,
        action: copy.nudge.retest(r),
      };
    }
  }
  return null;
}

// ---------------------------------------------------------------- next steps (T-1001 to T-1003)

export interface PanelActions {
  /** "Create retest tasks (N)": the affected tests the user can see. */
  retest: { label: string; tests: string[] } | null;
  /** "Request re-approval": hidden while the editor/committer nudge offers the same comment. */
  reapproval: { roles: string[] } | null;
  /** "Mark as not material": the roles it would cover. */
  dismiss: { roles: string[] } | null;
  /** The viewer's own latest decisions that can be undone. */
  undoDismissal: boolean;
  undoReapproval: boolean;
}

/** What the viewer can do next. Null when there is nothing to offer. Pure. */
export function actionsFor(
  record: IssueRecord,
  viewer: AccountId | undefined,
  nudge: Nudge | null,
): PanelActions | null {
  const tests = testsToRetest(record).map((t) => t.key!);
  const stale = record.evidence.filter((e) => e.state === 'stale');
  const toDismiss = dismissible(record);
  const roles = (list: Evidence[]) => [...new Set(list.map((e) => roleLabel(e.kind)))];
  const actions: PanelActions = {
    retest:
      tests.length && (stale.length || toDismiss.length)
        ? { label: copy.remediation.button(tests.length), tests }
        : null,
    reapproval: stale.length && !nudge ? { roles: roles(stale) } : null,
    dismiss: toDismiss.length ? { roles: roles(toDismiss) } : null,
    undoDismissal: undoableDismissal(record, viewer) !== null,
    undoReapproval: undoableReapproval(record, viewer) !== null,
  };
  const any =
    actions.retest ||
    actions.reapproval ||
    actions.dismiss ||
    actions.undoDismissal ||
    actions.undoReapproval;
  return any ? actions : null;
}

// ---------------------------------------------------------------- rule feedback (T-0603)

export interface RuleFeedbackView {
  /** Fired rules the viewer can mark "Not relevant here". */
  rules: string[];
  /** The viewer's feedback on this issue that can be undone, newest first. */
  undo: Array<{ id: string; rule: string; label: string }>;
}

export function ruleFeedbackView(
  record: IssueRecord,
  feedback: readonly RuleFeedback[],
  viewer: AccountId | undefined,
): RuleFeedbackView {
  return {
    rules: viewer ? (record.assessment?.rules ?? []).map((r) => r.id) : [],
    undo: undoableFeedback(feedback, record.issueId, viewer).map((f) => ({
      id: f.id,
      rule: f.rule,
      label: copy.ruleFeedback.undo(f.rule),
    })),
  };
}

// ---------------------------------------------------------------- filters (T-0904)

export interface FilterView {
  id: FilterId;
  label: string;
  name: string;
  jql: string;
}

export function filtersFor(projectKey: string): FilterView[] {
  try {
    return readyMadeFilters(projectKey).map((f) => ({
      id: f.id,
      label: f.id === 'stale-approvals' ? copy.filters.staleLabel : copy.filters.codeLabel,
      name: f.name,
      jql: f.jql,
    }));
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------- status marks (T-0807)

/** Icon names the UI Kit Icon understands; each status has a word as well as a colour. */
export type StatusGlyph =
  'status-success' | 'status-warning' | 'status-error' | 'status-information';

/** Colour is never the only signal: every headline tone has an icon and a word. */
export const STATUS_MARK: Record<HeadlineTone, { glyph: StatusGlyph; word: string }> = {
  green: { glyph: 'status-success', word: copy.status.current },
  amber: { glyph: 'status-warning', word: copy.status.check },
  red: { glyph: 'status-error', word: copy.status.stale },
  grey: { glyph: 'status-information', word: copy.status.notApproved },
};

// ---------------------------------------------------------------- first-run tour (T-0807)

export interface TourView {
  steps: Array<{ title: string; body: string }>;
}

/** Shown until the viewer finishes or skips it (remembered per user). */
export function tourFor(viewer: AccountId | undefined, tourDone: boolean): TourView | null {
  return viewer && !tourDone ? { steps: [...copy.tour.steps] } : null;
}

// ---------------------------------------------------------------- Rovo test drafts (T-1004)

/** The ChangeGuard Rovo agent (manifest `rovo:agent` key and name; both at most 30 characters). */
export const ROVO_AGENT = { key: 'changeguard-agent', name: copy.appName } as const;

export interface DraftTestsView {
  label: string;
  hint: string;
  /** The prepared request sent to the agent, also shown to copy if Rovo cannot open. */
  prompt: string;
  agentKey: string;
  agentName: string;
}

/** Offered once the story has changed, so there is something to write tests for. */
export function draftTestsFor(record: IssueRecord, tabs: PanelTabs): DraftTestsView | null {
  if (tabs.whatChanged.from === null) return null;
  return {
    label: copy.draftTests.button,
    hint: copy.draftTests.hint,
    prompt: copy.draftTests.prompt(record.issueKey),
    agentKey: ROVO_AGENT.key,
    agentName: ROVO_AGENT.name,
  };
}

// ---------------------------------------------------------------- the whole panel

export interface PanelView {
  issueKey: string;
  version: { v: number; at: string; saves: number };
  headline: Headline;
  timeline: TimelineModel;
  tabs: PanelTabs;
  signOff: SignOffControl;
  nudge: Nudge | null;
  actions: PanelActions | null;
  ruleFeedback: RuleFeedbackView;
  filters: FilterView[];
  /** Linked items left out because the user cannot see them. */
  hidden: number;
  /** Who is looking, and which tab the panel opens on (T-0806). */
  role: RoleView;
  /** First-run tour, until the viewer finishes or skips it (T-0807). */
  tour: TourView | null;
  /** "Draft test updates" in Rovo (T-1004). */
  draftTests: DraftTestsView | null;
  /** Icon and word for the headline (T-0807). */
  mark: { glyph: StatusGlyph; word: string };
  /** Teams that own the issue and its linked items, from Teamwork Graph (T-1501); null hides it. */
  teams: TeamsView | null;
}

export interface TeamsView {
  title: string;
  lines: Array<{ text: string; url?: string }>;
}

/** At most this many teams are listed. */
const MAX_TEAMS = 5;

export function teamsView(teams: readonly TeamToTell[]): TeamsView | null {
  if (teams.length === 0) return null;
  return {
    title: copy.teams.title,
    lines: teams.slice(0, MAX_TEAMS).map((t) => ({
      text: copy.teams.line(t.name, t.items),
      ...(t.url ? { url: t.url } : {}),
    })),
  };
}

export function panelView(
  record: IssueRecord,
  hidden = 0,
  viewer?: AccountId,
  feedback: readonly RuleFeedback[] = [],
  prefs: ViewerPrefs = { tourDone: false },
  teams: readonly TeamToTell[] = [],
): PanelView {
  const latest = record.versions[record.versions.length - 1];
  const headline = headlineFor(record);
  const nudge = nudgeFor(record, viewer);
  const tabs = tabsFor(record);
  return {
    issueKey: record.issueKey,
    version: {
      v: latest?.v ?? 0,
      at: latest?.capturedAt ?? '',
      saves: latest?.coalescedSaves ?? 0,
    },
    headline,
    timeline: buildTimeline(timelineInput(record)),
    tabs,
    signOff: signOffControl(headline, record),
    nudge,
    actions: actionsFor(record, viewer, nudge),
    ruleFeedback: ruleFeedbackView(record, feedback, viewer),
    filters: filtersFor(record.projectKey),
    hidden,
    role: roleView(record, viewer, prefs.role),
    tour: tourFor(viewer, prefs.tourDone),
    draftTests: draftTestsFor(record, tabs),
    mark: STATUS_MARK[headline.tone],
    teams: teamsView(teams),
  };
}
