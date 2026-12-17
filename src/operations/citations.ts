/**
 * Plain, citable data shared by the eight agent operations (FR-30, FR-31): sign-offs with the
 * version and code they covered, the changes since a sign-off, and code that landed after it.
 * Rovo and MCP clients return this as-is, so every claim can name an issue key, a version
 * number, a commit id or a PR number. Field names avoid internal words ("evidence",
 * "baseline", "hash") so the agent does not repeat them. Pure.
 */
import { coveredSince, coveredVersion } from '../core/evidence/lifecycle';
import { diffVersions, type TextDiff } from '../core/requirement/diff';
import { roleLabel } from '../core/summary/property-summary';
import type {
  CodeEvent,
  DriftType,
  Evidence,
  FieldDiff,
  IssueRecord,
  Version,
} from '../core/types';

/** "https://site.atlassian.net/browse/PAY-102", when the site address is known. */
export function issueUrl(key: string, siteUrl?: string): string | undefined {
  return siteUrl ? `${siteUrl.replace(/\/+$/, '')}/browse/${key}` : undefined;
}

/** `{ key, url? }` for an issue. */
export const issueRef = (key: string, siteUrl?: string) => {
  const url = issueUrl(key, siteUrl);
  return url ? { key, url } : { key };
};

export const shortSha = (sha: string) => sha.slice(0, 7);

export type SignOffState = 'current' | 'stale' | 'needs a check';
const STATE: Record<Exclude<Evidence['state'], 'superseded'>, SignOffState> = {
  valid: 'current',
  stale: 'stale',
  'possibly-stale': 'needs a check',
};

export interface SignOffCitation {
  role: string;
  approvedBy: string;
  approvedAt: string;
  /** The requirement version the sign-off covers. */
  approvedVersion: number;
  /** The code the sign-off covers: commit ids and pull requests with their head commit. */
  approvedCode: { commits: string[]; pullRequests: Array<{ id: number; headCommit: string }> };
  state: SignOffState;
  /** Why it is stale: the requirement, the code or the design changed. */
  cause?: DriftType;
  changedSince?: { version?: number; commit?: string; at?: string };
  /** Marked "not material" by someone, with their reason. */
  markedNotMaterial?: { by: string; reason: string; at: string };
  recordedFrom: string;
}

/** Live sign-offs (replaced ones left out), oldest first. */
export const liveSignOffs = (record: IssueRecord): Evidence[] =>
  record.evidence.filter((e) => e.state !== 'superseded');

export function signOffCitation(e: Evidence): SignOffCitation {
  const state = STATE[e.state as keyof typeof STATE] ?? 'current';
  const since = e.staleSince;
  return {
    role: roleLabel(e.kind),
    approvedBy: e.by,
    approvedAt: e.at,
    approvedVersion: coveredVersion(e),
    approvedCode: {
      commits: e.codeBaseline.shas.map(shortSha),
      pullRequests: e.codeBaseline.prs.map((p) => ({ id: p.id, headCommit: shortSha(p.headSha) })),
    },
    state,
    ...(e.staleCause && state !== 'current' ? { cause: e.staleCause } : {}),
    ...(since && state !== 'current'
      ? {
          changedSince: {
            ...(since.version !== undefined ? { version: since.version } : {}),
            ...(since.sha ? { commit: shortSha(since.sha) } : {}),
            ...(since.at ? { at: since.at } : {}),
          },
        }
      : {}),
    ...(e.dismissal
      ? {
          markedNotMaterial: { by: e.dismissal.by, reason: e.dismissal.reason, at: e.dismissal.at },
        }
      : {}),
    recordedFrom: e.source,
  };
}

export const signOffCitations = (record: IssueRecord) => liveSignOffs(record).map(signOffCitation);

export type IssueState = 'stale' | 'needs a check' | 'current' | 'not approved';

/** One word for the whole issue: any stale sign-off wins, then "needs a check". */
export function issueState(record: IssueRecord): IssueState {
  const live = liveSignOffs(record);
  if (!live.length) return 'not approved';
  if (live.some((e) => e.state === 'stale')) return 'stale';
  if (live.some((e) => e.state === 'possibly-stale')) return 'needs a check';
  return 'current';
}

export const latestVersion = (record: IssueRecord): Version | undefined =>
  record.versions[record.versions.length - 1];

/** The changes recorded on one version (the classified diff from the version before). */
export function changeCitations(diffs: readonly FieldDiff[]) {
  return diffs.map((d) => ({
    field: d.field,
    ...(d.acId ? { criterion: d.acId } : {}),
    kind: d.class,
    ...(d.numbers?.length ? { numbers: d.numbers } : {}),
    ...(d.conditions?.length ? { conditions: d.conditions } : {}),
    ...(d.obligation ? { obligation: d.obligation } : {}),
    ...(d.removedValues?.length ? { removedValues: d.removedValues } : {}),
  }));
}

export interface TextChange {
  field: string;
  /** Acceptance criterion id (AC-1 …) when the change is in one criterion. */
  criterion?: string;
  change: 'added' | 'removed' | 'changed';
  before: string;
  after: string;
}

const MAX_TEXT = 2000;
const clip = (s: string) => (s.length > MAX_TEXT ? `${s.slice(0, MAX_TEXT)}…` : s);

const toTextChange = (d: TextDiff): TextChange => ({
  field: d.field,
  ...(d.acId ? { criterion: d.acId } : {}),
  change: d.kind,
  before: clip(d.before),
  after: clip(d.after),
});

/**
 * The text changes from version `from` to the latest version, or undefined when the text of
 * either version is no longer stored (only the latest and signed-off versions keep it).
 */
export function textChangesSince(record: IssueRecord, from: number): TextChange[] | undefined {
  const before = record.versions.find((v) => v.v === from);
  const after = latestVersion(record);
  if (!before?.fields || !after?.fields) return undefined;
  if (before.v === after.v) return [];
  return diffVersions(
    { fields: before.fields, ...(before.acItems ? { acItems: before.acItems } : {}) },
    { fields: after.fields, ...(after.acItems ? { acItems: after.acItems } : {}) },
  ).map(toTextChange);
}

/** Every classified change recorded on versions after `from`, oldest first. */
export const diffsAfter = (record: IssueRecord, from: number): FieldDiff[] =>
  record.versions.filter((v) => v.v > from).flatMap((v) => v.diffFromPrevious);

/** Sign-offs made stale by a requirement change. */
export const requirementStale = (record: IssueRecord) =>
  liveSignOffs(record).filter((e) => e.state === 'stale' && e.staleCause === 'requirement');

/** The oldest requirement version a stale sign-off still covers, if any. */
export function oldestStaleVersion(record: IssueRecord): number | undefined {
  const versions = requirementStale(record).map(coveredVersion);
  return versions.length ? Math.min(...versions) : undefined;
}

export interface CodeEventCitation {
  at: string;
  type: CodeEvent['type'];
  commit: string;
  message?: string;
  branch?: string;
  pullRequest?: number;
  files?: string[];
  /** "material" changes can make a sign-off stale; "minor" ones (tests, docs) cannot. */
  kind: CodeEvent['class'];
  highRiskPath: boolean;
}

export function codeEventCitation(e: CodeEvent): CodeEventCitation {
  return {
    at: e.at,
    type: e.type,
    commit: shortSha(e.sha),
    ...(e.message ? { message: e.message } : {}),
    ...(e.branch ? { branch: e.branch } : {}),
    ...(e.prId !== undefined ? { pullRequest: e.prId } : {}),
    ...(e.files ? { files: e.files.slice(0, 20) } : {}),
    kind: e.class,
    highRiskPath: e.highRisk,
  };
}

/** Code events after the sign-off (or after its "not material" mark), oldest first. */
export const codeAfterSignOff = (record: IssueRecord, e: Evidence): CodeEvent[] => {
  const since = Date.parse(coveredSince(e));
  return record.code.events
    .filter((c) => Date.parse(c.at) > since)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
};

/** Sign-offs made stale by new code. */
export const codeStale = (record: IssueRecord) =>
  liveSignOffs(record).filter((e) => e.state === 'stale' && e.staleCause === 'code');

/** Material code that landed after any code-stale sign-off, oldest first, once per commit. */
export function materialCodeAfterStale(record: IssueRecord): CodeEvent[] {
  const seen = new Set<string>();
  return codeStale(record)
    .flatMap((e) => codeAfterSignOff(record, e))
    .filter((c) => c.class === 'material')
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .filter((c) => (seen.has(c.sha) ? false : (seen.add(c.sha), true)));
}
