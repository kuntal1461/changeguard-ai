/**
 * Reads the issue's change history (Jira changelog) since the last one we handled, so the
 * order of edits and sign-offs comes from Jira, not from when our trigger happened to run.
 * Triggers can arrive late: by then the issue may already hold edits made *after* a
 * sign-off, and those must not be counted as part of what was signed off. Pure.
 */
import type { AccountId, EvidenceKind, IsoTime } from '../types';
import { evidenceKindFor, statusTransition, type ChangelogItem } from './status-map';

/** One entry of the issue changelog, oldest first. `id` is Jira's increasing history id. */
export interface IssueHistory {
  id: string;
  created: IsoTime;
  author?: AccountId;
  items: readonly ChangelogItem[];
}

export interface SignOffStep {
  historyId: string;
  at: IsoTime;
  by?: AccountId;
  to: string;
  kind: EvidenceKind;
  /** A tracked field was edited after this sign-off, in the same batch of history. */
  editedAfter: boolean;
}

export interface HistoryPlan {
  /** Highest history id seen, to store as the new high-water mark. */
  lastId?: string;
  /** Author of the latest edit to a tracked field. */
  lastEditor?: AccountId;
  /** Jira's time of the latest edit to a tracked field: the version's time (not the run's). */
  lastEditAt?: IsoTime;
  /** Any status change at all: it ends the quick-save merge window. */
  statusChanged: boolean;
  signOffs: SignOffStep[];
}

export const TRACKED_FIELD_IDS = [
  'summary',
  'description',
  'components',
  'fixVersions',
  'priority',
  'labels',
];

const num = (id: string) => (/^\d+$/.test(id) ? Number(id) : Number.NaN);

/** True when history id `a` is newer than `b` (numeric ids; falls back to string order). */
export function isNewer(a: string, b: string | undefined): boolean {
  if (b === undefined) return true;
  const [x, y] = [num(a), num(b)];
  return Number.isNaN(x) || Number.isNaN(y) ? a > b : x > y;
}

/** Changelog `field` names (older entries carry no `fieldId`), lower-case. */
const TRACKED_FIELD_NAMES = new Set([
  'summary',
  'description',
  'component',
  'fix version',
  'priority',
  'labels',
  'acceptance criteria',
]);

function editsTracked(items: readonly ChangelogItem[], tracked: ReadonlySet<string>): boolean {
  return items.some((i) => {
    const id = typeof i['fieldId'] === 'string' ? i['fieldId'] : undefined;
    if (id !== undefined) return tracked.has(id);
    const name = typeof i['field'] === 'string' ? i['field'].toLowerCase() : undefined;
    return name !== undefined && TRACKED_FIELD_NAMES.has(name);
  });
}

export function planHistories(
  histories: readonly IssueHistory[],
  opts: {
    after?: string;
    acFieldId?: string;
    statusMap: Readonly<Record<string, EvidenceKind>>;
  },
): HistoryPlan {
  const tracked = new Set([...TRACKED_FIELD_IDS, ...(opts.acFieldId ? [opts.acFieldId] : [])]);
  const fresh = histories
    .filter((h) => isNewer(h.id, opts.after))
    .sort((a, b) => (isNewer(a.id, b.id) ? 1 : isNewer(b.id, a.id) ? -1 : 0));

  const plan: HistoryPlan = { statusChanged: false, signOffs: [] };
  for (const h of fresh) {
    plan.lastId = h.id;
    if (editsTracked(h.items, tracked)) {
      if (h.author) plan.lastEditor = h.author;
      if (h.created) plan.lastEditAt = h.created;
      for (const s of plan.signOffs) s.editedAfter = true;
    }
    const transition = statusTransition({ items: h.items });
    if (!transition) continue;
    plan.statusChanged = true;
    const kind = evidenceKindFor(transition.to, opts.statusMap);
    if (kind) {
      plan.signOffs.push({
        historyId: h.id,
        at: h.created,
        ...(h.author ? { by: h.author } : {}),
        to: transition.to,
        kind,
        editedAfter: false,
      });
    }
  }
  return plan;
}

/**
 * True when the status changed at or after `since` (e.g. the latest version's time). A status
 * change ends the quick-save merge window, also when it was handled in an earlier run.
 */
export function statusChangedSince(histories: readonly IssueHistory[], since: IsoTime): boolean {
  const from = Date.parse(since);
  return histories.some((h) => {
    const at = Date.parse(h.created);
    return !Number.isNaN(at) && at >= from && statusTransition({ items: h.items }) !== undefined;
  });
}
