/**
 * Everything the risk rules read (architecture.md "Scoring"). Built from the issue record by
 * core/assess.ts; rules never fetch anything. Pure data.
 */
import type { CodeDrift } from '../code/code-drift';
import type { Echo, Evidence, FieldDiff } from '../types';

/** One classified requirement change, with the text on both sides (for reasons). */
export interface RequirementChange {
  diff: FieldDiff;
  before: string;
  after: string;
}

export interface LinkedTest {
  key: string;
  /** AC ids the test names, if any (R7 then counts only tests covering changed items). */
  covers?: readonly string[];
}

export interface RiskContext {
  currentVersion: number;
  status: string;
  /** Lower-case status names that count as late-stage (R8). */
  lateStageStatuses: readonly string[];
  fixVersions: ReadonlyArray<{ name: string; released: boolean }>;
  /** All evidence on the issue, after lifecycle updates (superseded included, for R12). */
  evidence: readonly Evidence[];
  /** Account id → display name for reasons ("by Priya"). */
  names?: Readonly<Record<string, string>>;
  /** Requirement changes since the evidence that is now stale. */
  requirementChanges: readonly RequirementChange[];
  /** Word counts of the requirement text then and now (R10). */
  textWords?: { before: number; after: number };
  scopeGrowthRatio: number;
  /** R10 also needs at least this many added words, so short texts don't trip it. */
  scopeGrowthMinWords: number;
  linkedTests: readonly LinkedTest[];
  echoes: readonly Echo[];
  /** Code drift per QA / product / UAT evidence (R13, R14). */
  codeDrift: ReadonlyArray<{ evidence: Evidence; drift: CodeDrift }>;
  highRiskPaths: readonly string[];
  /** PRs merged while the requirement was at an older version, now changed (R15). */
  mergedOnOlderVersion: ReadonlyArray<{ pr: number; version: number }>;
  /** Design document drift (R16), with the reason already worded. */
  designDrift?: { reason: string };
  /** Deployed commits not covered by QA evidence (R17). */
  deploymentDrift?: { shas: readonly string[]; inferred?: true };
}
