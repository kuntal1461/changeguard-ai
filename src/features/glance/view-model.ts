/**
 * Issue record → the sidebar glance (T-0902, FR-46): one worded, coloured lozenge and one line
 * of cause, so "is this approval still valid?" is answered without opening the panel. Pure.
 * All words come from shared/copy.ts.
 */
import { coveredSince, coveredVersion } from '../../core/evidence/lifecycle';
import { roleLabel } from '../../core/summary/property-summary';
import type { Evidence, IssueRecord } from '../../core/types';
import { copy } from '../../shared/copy';

export type GlanceState = 'stale' | 'check' | 'current' | 'not-approved';

/** UI Kit Lozenge appearances: red, amber, green, grey. */
export type GlanceAppearance = 'removed' | 'moved' | 'success' | 'default';

export interface GlanceView {
  state: GlanceState;
  appearance: GlanceAppearance;
  /** The lozenge word: Stale / Check / Current / Not approved. */
  label: string;
  /** One line of cause. */
  cause: string;
  /** "+1 more in the ChangeGuard panel." when more than one sign-off needs a look. */
  more?: string;
  /** "Risk 94 (Critical)" when a sign-off needs a look. */
  risk?: string;
}

const APPEARANCE: Record<GlanceState, GlanceAppearance> = {
  stale: 'removed',
  check: 'moved',
  current: 'success',
  'not-approved': 'default',
};

const short = (sha: string) => sha.slice(0, 7);

function view(state: GlanceState, cause: string, extra: Partial<GlanceView> = {}): GlanceView {
  return {
    state,
    appearance: APPEARANCE[state],
    label: copy.glance.lozenge[state],
    cause,
    ...extra,
  };
}

function cause(e: Evidence, record: IssueRecord): string {
  const role = roleLabel(e.kind);
  if (e.state === 'possibly-stale')
    return e.staleCause === 'design'
      ? copy.glance.checkDesignCause(role, coveredVersion(e))
      : copy.glance.checkCause(role, coveredVersion(e));
  if (e.staleCause === 'code') {
    const since = coveredSince(e);
    const commits = [
      ...new Set(
        record.code.events
          .filter((c) => c.class === 'material' && c.at > since)
          .map((c) => short(c.sha)),
      ),
    ];
    if (!commits.length && e.staleSince?.sha) commits.push(short(e.staleSince.sha));
    return copy.glance.codeCause(role, commits);
  }
  if (e.staleCause === 'design') return copy.glance.designCause(role);
  const latest = record.versions[record.versions.length - 1];
  return copy.glance.requirementCause(role, coveredVersion(e), latest?.v ?? coveredVersion(e));
}

/** QA first, as the worked examples lead with it; then product, UAT, tech, design, dev. */
const ORDER: readonly string[] = ['qa', 'product', 'uat', 'pr', 'design-review', 'dev-start'];
const byRole = (a: Evidence, b: Evidence) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind);

/** `record` is undefined when ChangeGuard has not seen the issue yet. */
export function glanceView(record: IssueRecord | undefined): GlanceView {
  if (!record) return view('not-approved', copy.glance.notChecked);
  const live = record.evidence.filter((e) => e.state !== 'superseded');
  if (!live.length) return view('not-approved', copy.glance.notApproved);

  const stale = live.filter((e) => e.state === 'stale').sort(byRole);
  const check = live.filter((e) => e.state === 'possibly-stale').sort(byRole);
  const flagged = [...stale, ...check];
  if (flagged.length) {
    const others = flagged.length - 1;
    return view(stale.length ? 'stale' : 'check', cause(flagged[0]!, record), {
      ...(others ? { more: copy.glance.more(others) } : {}),
      risk: copy.glance.risk(record.assessment?.score ?? 0, record.assessment?.band ?? 'Low'),
    });
  }

  const roles = [...new Set([...live].sort(byRole).map((e) => roleLabel(e.kind)))];
  return view('current', copy.glance.current(roles));
}
