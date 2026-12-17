/**
 * Role-aware default view (T-0806, FR-47). Works out who is looking from their own activity on
 * this issue, newest first: their sign-offs (QA/UAT → QA, product/design → product owner,
 * dev-start/PR → developer), the story versions they made (product owner) and the commits they
 * pushed (developer). A view the user picked wins. Release managers have no activity on the issue,
 * so that view is only ever picked; it opens on Risk and links to the project page. Pure.
 */
import { UNKNOWN_ACTOR } from '../../core/requirement/coalesce';
import type { AccountId, EvidenceKind, IssueRecord } from '../../core/types';
import { VIEWER_ROLES, type ViewerRole } from '../../operations/panel-preferences';
import { copy } from '../../shared/copy';

/** The six tabs, in the order the panel shows them. */
export const TAB_ORDER = ['whatChanged', 'code', 'impact', 'echoes', 'risk', 'history'] as const;
export type PanelTab = (typeof TAB_ORDER)[number];

/** QA → the retest plan, PO → what their edit changed, Dev → code, release manager → risk. */
export const ROLE_TAB: Record<ViewerRole, PanelTab> = {
  qa: 'impact',
  product: 'whatChanged',
  dev: 'code',
  release: 'risk',
};

const KIND_ROLE: Record<EvidenceKind, ViewerRole> = {
  qa: 'qa',
  uat: 'qa',
  product: 'product',
  'design-review': 'product',
  'dev-start': 'dev',
  pr: 'dev',
};

export type RoleSource = 'sign-off' | 'edit' | 'code';

export interface InferredRole {
  role: ViewerRole;
  because: RoleSource;
}

/** The viewer's role from their newest activity on the issue; null when they have none. */
export function inferRole(record: IssueRecord, viewer?: AccountId): InferredRole | null {
  if (!viewer || viewer === UNKNOWN_ACTOR) return null;
  // Same time: a sign-off says more than an edit, an edit more than a commit.
  const signals: Array<{ at: number; rank: number } & InferredRole> = [
    ...record.evidence
      .filter((e) => e.by === viewer)
      .map((e) => ({
        at: Date.parse(e.at),
        rank: 0,
        role: KIND_ROLE[e.kind],
        because: 'sign-off' as const,
      })),
    ...record.versions
      .filter((v) => v.by === viewer)
      .map((v) => ({
        at: Date.parse(v.capturedAt),
        rank: 1,
        role: 'product' as const,
        because: 'edit' as const,
      })),
    ...record.code.events
      .filter((c) => c.author === viewer)
      .map((c) => ({
        at: Date.parse(c.at),
        rank: 2,
        role: 'dev' as const,
        because: 'code' as const,
      })),
  ].filter((s) => !Number.isNaN(s.at));
  signals.sort((a, b) => b.at - a.at || a.rank - b.rank);
  const top = signals[0];
  return top ? { role: top.role, because: top.because } : null;
}

export interface RoleView {
  /** The view in use: picked, else worked out, else none. */
  role: ViewerRole | null;
  /** True when the user picked it. */
  chosen: boolean;
  /** Index into TAB_ORDER the tabs open on. */
  defaultTab: number;
  /** "Opened on Impact for QA, from your sign-offs." */
  note: string;
  /** The view picker: "Automatic" first, then each role. */
  options: Array<{ value: ViewerRole | 'auto'; label: string }>;
  /** Release manager: show the link to the project page. */
  projectPage: boolean;
}

export function roleView(
  record: IssueRecord,
  viewer: AccountId | undefined,
  picked: ViewerRole | undefined,
): RoleView {
  const inferred = inferRole(record, viewer);
  const role = picked ?? inferred?.role ?? null;
  const tab: PanelTab = role ? ROLE_TAB[role] : 'whatChanged';
  return {
    role,
    chosen: Boolean(picked),
    defaultTab: TAB_ORDER.indexOf(tab),
    note: !role
      ? copy.role.noteNone
      : picked
        ? copy.role.notePicked(copy.role.name[role], copy.tabs[tab])
        : copy.role.noteInferred(
            copy.role.name[role],
            copy.tabs[tab],
            copy.role.because[inferred!.because],
          ),
    options: [
      {
        value: 'auto',
        label: copy.role.auto(inferred ? copy.role.name[inferred.role] : undefined),
      },
      ...VIEWER_ROLES.map((r) => ({ value: r, label: copy.role.name[r] })),
    ],
    projectPage: role === 'release',
  };
}
