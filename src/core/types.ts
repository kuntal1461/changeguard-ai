/**
 * ChangeGuard domain types — THE TEAM CONTRACT.
 *
 * STATUS: DRAFT (T-0110). Review with your teammate, then mark LOCKED below.
 * After it is locked, change it only when both people agree (docs/folder-structure.md §8).
 *
 * Source: the issue-record JSON in docs/architecture.md "Data model and storage".
 * Pure types only: no imports from Forge or anywhere outside core/.
 */

// ---------------------------------------------------------------- shared basics

/** ISO-8601 timestamp, e.g. "2026-12-15T10:42:00Z". */
export type IsoTime = string;
/** Atlassian account id. */
export type AccountId = string;

export type Band = 'Low' | 'Medium' | 'High' | 'Critical';
export type DriftType = 'requirement' | 'code' | 'design';

// ---------------------------------------------------------------- requirement side

/** Fields that define the requirement (status, assignee and comments are NOT tracked). */
export type TrackedField =
  | 'summary'
  | 'description'
  | 'acceptanceCriteria'
  | 'components'
  | 'fixVersions'
  | 'priority'
  | 'labels';

/** Normalised field values: text fields are plain text, multi-value fields are sorted lists. */
export type TrackedFields = Partial<Record<TrackedField, string | string[]>>;

/** One acceptance criterion with a stable id (AC-1, AC-2 …) kept across rewording. */
export interface AcItem {
  id: string;
  text: string;
}

export type ChangeClass = 'cosmetic' | 'editorial' | 'material';

/** Classified difference for one field or one AC item. */
export interface FieldDiff {
  field: TrackedField;
  /** Set when the diff is for one AC item. */
  acId?: string;
  class: ChangeClass;
  /** Changed numbers, e.g. "100000 → 50000". */
  numbers?: string[];
  /** Added (+) or removed (-) condition words, e.g. "+exempt". */
  conditions?: string[];
  /** Obligation change, e.g. "should → must". */
  obligation?: string;
  /** Values removed by this change, used for echo search. */
  removedValues?: string[];
}

/** One snapshot of the tracked fields. A new version is stored only when the hash changes. */
export interface Version {
  v: number;
  /** SHA-256 of the normalised tracked fields. */
  hash: string;
  capturedAt: IsoTime;
  by: AccountId;
  /** "Why did this change?" answer from the editor nudge. */
  reason?: string;
  /** How many saves were merged into this version (coalescing, FR-3). */
  coalescedSaves: number;
  /** Full text is kept only for the latest version and versions with evidence (storage cap). */
  fields?: TrackedFields;
  acItems?: AcItem[];
  diffFromPrevious: FieldDiff[];
}

// ---------------------------------------------------------------- code side

export type CodeSource = 'bitbucket' | 'github' | 'dev-info';
export type PrState = 'OPEN' | 'MERGED' | 'DECLINED';
export type CodeEventType = 'push' | 'pr-opened' | 'pr-updated' | 'pr-merged';
export type CodeClass = 'minor' | 'material';

export interface PullRequestRef {
  id: number;
  title: string;
  state: PrState;
  headSha: string;
  /** Capped at 100 paths. Missing = unknown, which counts as material. */
  files?: string[];
  repo?: string;
  url?: string;
}

export interface CodeEvent {
  at: IsoTime;
  type: CodeEventType;
  sha: string;
  author?: AccountId;
  message?: string;
  branch?: string;
  prId?: number;
  /** Missing = unknown (counts as material). */
  files?: string[];
  class: CodeClass;
  /** Touches a high-risk path (rule R14). */
  highRisk: boolean;
}

/** State of the linked code at a moment: PRs with their head commit, plus the newest commit per branch. */
export interface CodeBaseline {
  shas: string[];
  prs: Array<{ id: number; headSha: string }>;
}

export interface CodeState {
  source: CodeSource;
  prs: PullRequestRef[];
  /** Capped at the last 50 events. */
  events: CodeEvent[];
  lastSyncedAt?: IsoTime;
}

// ---------------------------------------------------------------- evidence

export type EvidenceKind = 'dev-start' | 'pr' | 'qa' | 'product' | 'uat' | 'design-review';
export type EvidenceState = 'valid' | 'stale' | 'possibly-stale' | 'superseded';

/** A moment when someone relied on the requirement and the code (FR-6 to FR-9). */
export interface Evidence {
  id: string;
  kind: EvidenceKind;
  by: AccountId;
  at: IsoTime;
  /** Requirement version this evidence covered. */
  version: number;
  codeBaseline: CodeBaseline;
  /** Design document version, for design-review evidence (FR-36). */
  designDoc?: { pageId: string; version: number };
  /** How it was recorded, e.g. "status:QA Approved", "button", "pr:41:merged". */
  source: string;
  /** Jira history (changelog) id of the status change that gave it, so it is recorded once. */
  historyId?: string;
  state: EvidenceState;
  staleCause?: DriftType;
  staleSince?: StaleSince;
  /**
   * "Not material" dismissal (FR-23). Covers changes up to `version` and up to `at`, so the
   * same change does not make the evidence stale again. `prior` lets the dismissal be undone.
   */
  dismissal?: {
    by: AccountId;
    at: IsoTime;
    reason: string;
    version: number;
    prior: { state: 'stale' | 'possibly-stale'; staleCause?: DriftType; staleSince?: StaleSince };
  };
  /** Set when newer evidence in the same role replaced this one; `prior` allows undo. */
  supersededBy?: { id: string; at: IsoTime; prior: Exclude<EvidenceState, 'superseded'> };
}

export interface StaleSince {
  version?: number;
  sha?: string;
  at?: IsoTime;
}

// ---------------------------------------------------------------- assessment

/** One fired risk rule, with points after weighting and a plain-language reason. */
export interface RuleHit {
  id: string; // "R1" … "R17"
  points: number;
  reason: string;
}

export type ImpactKind = 'test' | 'subtask' | 'child' | 'dependent' | 'page' | 'file' | 'design';
export type ImpactAction = 'Retest' | 'Review' | 'Check' | 'Update';

export interface ImpactItem {
  kind: ImpactKind;
  key?: string; // issue key
  path?: string; // file path
  pageId?: string;
  title?: string;
  pr?: number;
  /** AC ids this test covers, when the test names them. */
  covers?: string[];
  action: ImpactAction;
}

export interface Echo {
  kind: 'issue' | 'page';
  key?: string;
  pageId?: string;
  title?: string;
  value: string;
  /** The matching line, quoted. */
  line?: string;
}

export interface Assessment {
  /** Requirement version this assessment was computed for. */
  version: number;
  score: number;
  band: Band;
  drift: DriftType[];
  rules: RuleHit[];
  impact: ImpactItem[];
  /** Capped at 10. */
  echoes: Echo[];
  computedAt: IsoTime;
}

// ---------------------------------------------------------------- audit and record

export type AuditType =
  | 'version'
  | 'code'
  | 'evidence'
  | 'stale'
  | 'dismissal'
  | 'reapproval'
  | 'remediation'
  | 'rule-feedback'
  | 'override'
  | 'undo';

export interface AuditEntry {
  at: IsoTime;
  type: AuditType;
  by?: AccountId;
  detail: string;
}

/** Everything ChangeGuard stores for one issue: key `issue:{projectKey}:{issueId}`. */
export interface IssueRecord {
  issueId: string;
  issueKey: string;
  projectKey: string;
  /** Capped at the last 20 versions. */
  versions: Version[];
  code: CodeState;
  evidence: Evidence[];
  assessment?: Assessment;
  /** Capped at the last 50 entries. */
  audit: AuditEntry[];
  /** Newest Jira changelog (history) id already handled; edits and sign-offs are read in Jira's order from here. */
  lastHistoryId?: string;
}

/** Summary written to the `changeguard` issue property for JQL (FR-22). */
export interface IssuePropertySummary {
  stale: 'true' | 'false';
  risk: number;
  band: Band;
  staleRoles: string[];
  /** Indexed as an array, so `changeguardDrift = "code"` matches an issue with both kinds. */
  drift: DriftType[];
}

// ---------------------------------------------------------------- configuration

export interface ReleaseGateConfig {
  enabled: boolean;
  /** Status name the gate protects, e.g. "Ready for Release". */
  targetStatus: string;
  allowOverride: boolean;
}

/** Per-project settings: key `config:{projectKey}` (FR-28). */
export interface ProjectConfig {
  /** Status name (lower-case) → evidence kind. */
  statusMap: Record<string, EvidenceKind>;
  /** Custom field id of the acceptance criteria field, if found. */
  acFieldId?: string;
  /** Rule id → weight (default 1.0, lowered in 0.25 steps by feedback). */
  ruleWeights: Record<string, number>;
  minorPaths: string[];
  highRiskPaths: string[];
  releaseGate: ReleaseGateConfig;
}
