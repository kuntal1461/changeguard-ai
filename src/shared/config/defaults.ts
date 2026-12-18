/**
 * Default configuration used when a project has no `config:{projectKey}` (zero-config start, FR-5).
 * Values come from docs/architecture.md "Change detection and risk engine" and the PRD.
 */
import type { Band, EvidenceKind, ProjectConfig } from '../../core/types';
import type { ClassifyConfig } from '../../core/requirement/classify';
import type { AssessConfig } from '../../core/assess';

/** Status name (lower-case) → evidence kind (FR-6). Matched by name, so teams need no setup. */
export const DEFAULT_STATUS_MAP: Record<string, EvidenceKind> = {
  'in progress': 'dev-start',
  'qa approved': 'qa',
  'po approved': 'product',
  'product approved': 'product',
  'uat passed': 'uat',
  'design reviewed': 'design-review',
};

/** Field names that identify the acceptance criteria custom field (case-insensitive). */
export const AC_FIELD_NAMES = ['acceptance criteria', 'acceptance criterion', 'ac'];

/** Statuses that count as late-stage for rule R8. */
export const LATE_STAGE_STATUSES = ['in qa', 'qa approved', 'ready for release', 'done'];

/** Code changes touching only these paths are "minor" and never make evidence stale. */
export const DEFAULT_MINOR_PATHS = [
  '**/test/**',
  '**/tests/**',
  '**/__tests__/**',
  '**/*.test.*',
  '**/*.spec.*',
  '**/docs/**',
  '**/*.md',
  '.github/**',
  '.gitlab-ci.yml',
  'bitbucket-pipelines.yml',
  'Jenkinsfile',
  '.circleci/**',
];

/** No high-risk paths by default; projects add e.g. "src/payment/**" (rule R14). */
export const DEFAULT_HIGH_RISK_PATHS: string[] = [];

/** Repo files that are design artifacts (FR-36): tracked with their commits like linked pages. */
export const DESIGN_FILE_PATTERNS = [
  '**/*.puml',
  '**/*.mmd',
  '**/*.drawio',
  'docs/architecture/**',
];

/** Condition words whose addition or removal makes a change material (classifier rule 3). */
export const CONDITION_WORDS = [
  'if',
  'unless',
  'except',
  'exempt',
  'only',
  'not',
  'at least',
  'at most',
  'maximum',
  'minimum',
  'within',
];

/** Obligation words; a change between the groups is material (classifier rule 4). */
export const WEAK_OBLIGATION = ['may', 'should'];
export const STRONG_OBLIGATION = ['must', 'shall'];

export interface RuleDefinition {
  id: string;
  points: number;
  /** For rules that add points per item: the maximum total. */
  max?: number;
  summary: string;
}

/** Risk rules R1–R17 with their starting points (docs/architecture.md "Scoring"). */
export const RULES: readonly RuleDefinition[] = [
  { id: 'R1', points: 25, summary: 'A QA approval is now stale (either cause)' },
  { id: 'R2', points: 20, summary: 'A Product approval is now stale' },
  { id: 'R3', points: 15, summary: 'A Tech or UAT approval is now stale' },
  { id: 'R4', points: 20, summary: 'A number in the requirement changed' },
  { id: 'R5', points: 15, summary: 'A condition or exception was added or removed' },
  { id: 'R6', points: 15, summary: 'Acceptance criteria changed' },
  { id: 'R7', points: 3, max: 12, summary: 'Linked test issues exist (3 each, max 12)' },
  { id: 'R8', points: 10, summary: 'Status is late-stage' },
  { id: 'R9', points: 5, summary: 'Fix version is unreleased' },
  { id: 'R10', points: 10, summary: 'Requirement text grew by more than 30%' },
  {
    id: 'R11',
    points: 5,
    max: 10,
    summary: 'A removed value still appears elsewhere (5 each, max 10)',
  },
  { id: 'R12', points: 0, summary: 'Development started on an earlier requirement version' },
  { id: 'R13', points: 20, summary: 'Material code change after QA, product or UAT evidence' },
  { id: 'R14', points: 10, summary: 'That code change touches a high-risk path' },
  {
    id: 'R15',
    points: 15,
    summary: 'Merged implementation was built against an older requirement',
  },
  { id: 'R16', points: 10, summary: 'Design document drift' },
  { id: 'R17', points: 20, summary: 'Deployed code includes commits not covered by the QA sign-off' },
];

export const SCORE_CAP = 100;
/** If the only requirement change is editorial and there is no material code change. */
export const EDITORIAL_ONLY_CAP = 20;
/** "Not relevant here" lowers a rule's weight by this step (FR-29). */
export const WEIGHT_STEP = 0.25;

/** Lower bound of each band. */
export const BAND_THRESHOLDS: ReadonlyArray<{ band: Band; min: number }> = [
  { band: 'Critical', min: 80 },
  { band: 'High', min: 60 },
  { band: 'Medium', min: 30 },
  { band: 'Low', min: 0 },
];

/** Change-detection thresholds. */
export const COALESCE_WINDOW_MINUTES = 10;
/**
 * Code event times are commit times, not delivery times. When code arrived after a sign-off read
 * late from the history, commits timed within this window before the sign-off count as after it.
 */
export const LATE_PUSH_WINDOW_MS = 24 * 60 * 60 * 1000;
export const AC_MATCH_SIMILARITY = 0.6;
export const EDITORIAL_SIMILARITY = 0.9;

/** Classifier settings (rules 3, 4, 6) in the shape core/requirement/classify.ts expects. */
export const CLASSIFY_CONFIG: ClassifyConfig = {
  conditionWords: CONDITION_WORDS,
  weakObligation: WEAK_OBLIGATION,
  strongObligation: STRONG_OBLIGATION,
  editorialSimilarity: EDITORIAL_SIMILARITY,
};
export const SCOPE_GROWTH_RATIO = 0.3;
/** R10 needs at least this many added words, so a short text gaining a sentence is not "scope growth". */
export const SCOPE_GROWTH_MIN_WORDS = 15;

/** Storage caps (docs/architecture.md "Limits we hold ourselves to"). */
export const CAPS = {
  versions: 20,
  codeEvents: 50,
  auditEntries: 50,
  echoes: 10,
  filesPerPr: 100,
} as const;

/**
 * Echo search in Confluence (T-0703). On since Dec 18: the manifest has `search:confluence`
 * (approved with the design doc scopes). Set to false to search Jira only.
 */
export const ECHO_SEARCH_CONFLUENCE = true;

/**
 * Teamwork Graph reads (T-0408 cross-check, T-1206 deployments, T-1501 teams), as the user only.
 * Needs the read:graph:* scopes in the manifest and an org admin to grant them; when they are
 * missing the graph returns no rows (or an error) and every graph feature hides itself.
 */
export const TEAMWORK_GRAPH = true;

/**
 * Publish findings into Teamwork Graph (T-1502) through the `graph:connector` module, from the
 * background paths only. Nothing is written until an org admin connects ChangeGuard under
 * Connected apps > ChangeGuard > Connections. Set to false to stop writing; findings already in
 * the graph stay until the admin disconnects the connector.
 */
export const GRAPH_PUBLISH = true;

export const DEFAULT_PROJECT_CONFIG: ProjectConfig = {
  statusMap: DEFAULT_STATUS_MAP,
  ruleWeights: Object.fromEntries(RULES.map((r) => [r.id, 1])),
  minorPaths: DEFAULT_MINOR_PATHS,
  highRiskPaths: DEFAULT_HIGH_RISK_PATHS,
  releaseGate: { enabled: false, targetStatus: 'Ready for Release', allowOverride: true },
};

/** Engine settings for a project with no saved config (operations merge ProjectConfig over this). */
export const DEFAULT_ASSESS_CONFIG: AssessConfig = {
  classify: CLASSIFY_CONFIG,
  score: {
    rules: RULES,
    weights: DEFAULT_PROJECT_CONFIG.ruleWeights,
    cap: SCORE_CAP,
    editorialOnlyCap: EDITORIAL_ONLY_CAP,
    bands: BAND_THRESHOLDS,
  },
  minorPaths: DEFAULT_MINOR_PATHS,
  highRiskPaths: DEFAULT_HIGH_RISK_PATHS,
  lateStageStatuses: LATE_STAGE_STATUSES,
  scopeGrowthRatio: SCOPE_GROWTH_RATIO,
  scopeGrowthMinWords: SCOPE_GROWTH_MIN_WORDS,
};
