/**
 * "Sign off this version" / "Re-approve current state" (FR-7, T-0503). Records a sign-off as
 * the signed-in user on the current requirement version and the current code, then re-assesses
 * and stores the record (and the issue property). Runs as the user: the issue read checks they
 * can see it. Idempotent per version + code + role + user, so a double click adds nothing.
 */
import { captureBaseline } from '../core/code/baseline';
import { currentVersion, primaryDoc } from '../core/design/design-docs';
import { addEvidence } from '../core/evidence/lifecycle';
import { roleLabel } from '../core/summary/property-summary';
import type {
  AccountId,
  AuditEntry,
  CodeBaseline,
  Evidence,
  IssueRecord,
  IsoTime,
} from '../core/types';
import type { TrackingDeps } from './deps';
import { currentRecord } from './open-issue';
import { refreshIssue } from './refresh-issue';
import { ensureSetup, readTrackedIssue } from './setup';

/** Roles a person can sign off with from the panel (PR sign-offs come from the code host). */
export const SIGN_OFF_ROLES = ['qa', 'product', 'uat', 'dev-start', 'design-review'] as const;
export type SignOffRole = (typeof SIGN_OFF_ROLES)[number];

export const isSignOffRole = (value: unknown): value is SignOffRole =>
  typeof value === 'string' && (SIGN_OFF_ROLES as readonly string[]).includes(value);

export const BUTTON_SOURCE = 'button';

export interface SignOffInput {
  issueId: string;
  /** The signed-in user (resolver context), never taken from the request payload. */
  accountId: AccountId;
  role: SignOffRole;
}

export type SignOffOutcome = 'recorded' | 'already-signed-off';

/** Same code: same branch heads and the same PR heads. */
export function sameCode(a: CodeBaseline, b: CodeBaseline): boolean {
  const key = (x: CodeBaseline) =>
    JSON.stringify({
      shas: [...x.shas].sort(),
      prs: [...x.prs].sort((p, q) => p.id - q.id).map((p) => `${p.id}@${p.headSha}`),
    });
  return key(a) === key(b);
}

/** The live sign-off this click would duplicate, if any. Pure. */
export function existingSignOff(
  record: IssueRecord,
  input: Pick<SignOffInput, 'accountId' | 'role'>,
  version: number,
  code: CodeBaseline,
): Evidence | undefined {
  return record.evidence.find(
    (e) =>
      e.state === 'valid' &&
      e.kind === input.role &&
      e.by === input.accountId &&
      e.version === version &&
      sameCode(e.codeBaseline, code),
  );
}

export async function signOffVersion(
  deps: TrackingDeps,
  input: SignOffInput,
): Promise<{ record: IssueRecord; outcome: SignOffOutcome }> {
  if (!isSignOffRole(input.role)) throw new Error(`Unknown sign-off role: ${String(input.role)}`);
  if (!input.accountId) throw new Error('A sign-off needs the signed-in user.');

  // Bring the record up to date first, so the sign-off lands on the version the user sees.
  let record = await currentRecord(deps, input.issueId);
  const latest = record.versions[record.versions.length - 1];
  if (!latest) throw new Error(`Issue ${input.issueId} has no recorded version.`);
  const code = captureBaseline(record.code);
  if (existingSignOff(record, input, latest.v, code)) {
    return { record, outcome: 'already-signed-off' };
  }

  // A design review binds the design doc version too (FR-36): the doc changed most recently.
  // currentRecord just synced them, so the stored docs are current.
  const docs = deps.design ? await deps.design.store.load(record.issueId).catch(() => []) : [];
  const doc = input.role === 'design-review' ? primaryDoc(docs) : undefined;
  const docVersion = doc ? currentVersion(doc) : undefined;

  const now = deps.now();
  const replacesStale = record.evidence.some(
    (e) => e.kind === input.role && (e.state === 'stale' || e.state === 'possibly-stale'),
  );
  const evidence: Evidence = {
    id: deps.newId(),
    kind: input.role,
    by: input.accountId,
    at: now,
    version: latest.v,
    codeBaseline: code,
    source: BUTTON_SOURCE,
    state: 'valid',
    ...(doc && docVersion ? { designDoc: { pageId: doc.ref, version: docVersion.version } } : {}),
  };
  record = { ...record, evidence: addEvidence(record.evidence, evidence, now) };
  const role = roleLabel(input.role);
  const audit: AuditEntry[] = [
    {
      at: now,
      type: replacesStale ? 'reapproval' : 'evidence',
      by: input.accountId,
      detail: replacesStale
        ? `${role} re-approved v${latest.v} on the current code (Re-approve button)`
        : `${role} sign-off recorded on v${latest.v} (Sign off button)`,
    },
  ];

  const global = await ensureSetup(deps);
  const { issue, project } = await readTrackedIssue(deps, global, input.issueId);
  const saved = await refreshIssue(deps, record, issue, project, audit, {
    ...(deps.design ? { designDocs: docs } : {}),
  });
  deps.log?.(`ChangeGuard ${issue.key}: ${role} signed off v${latest.v} from the panel`);
  return { record: saved, outcome: 'recorded' };
}

export type RestoreOutcome = 'present' | 'restored' | 'missing-version' | 'newer-exists';

/**
 * Put back a sign-off that was given on `version` at `at` but is missing from the stored record
 * (a concurrent save overwrote it; used by the demo's last step). Idempotent: nothing happens
 * when that person's sign-off in that role on that version is there (in any state), or when a
 * later sign-off in the same role exists. The code it covered is the code as of `at`.
 */
export async function restoreSignOff(
  deps: TrackingDeps,
  input: SignOffInput & { version: number; at: IsoTime },
): Promise<RestoreOutcome> {
  if (!isSignOffRole(input.role)) throw new Error(`Unknown sign-off role: ${String(input.role)}`);
  const global = await ensureSetup(deps);
  const issue = await deps.jira.getIssue(input.issueId, global.acFieldId);
  const record = await deps.records.load(issue.projectKey, issue.id);
  if (!record?.versions.some((v) => v.v === input.version)) return 'missing-version';
  const mine = (e: Evidence) => e.kind === input.role && e.by === input.accountId;
  if (record.evidence.some((e) => mine(e) && e.version === input.version)) return 'present';
  if (
    record.evidence.some(
      (e) =>
        e.kind === input.role &&
        e.state !== 'superseded' &&
        Date.parse(e.at) > Date.parse(input.at),
    )
  )
    return 'newer-exists';

  const now = deps.now();
  const evidence: Evidence = {
    id: deps.newId(),
    kind: input.role,
    by: input.accountId,
    at: input.at,
    version: input.version,
    codeBaseline: captureBaseline(record.code, input.at),
    source: BUTTON_SOURCE,
    state: 'valid',
  };
  const audit: AuditEntry[] = [
    {
      at: now,
      type: 'evidence',
      by: input.accountId,
      detail: `${roleLabel(input.role)} sign-off on v${input.version} put back (it was lost by a save made at the same time)`,
    },
  ];
  const project = await deps.config.getProject(issue.projectKey);
  await refreshIssue(
    deps,
    { ...record, evidence: addEvidence(record.evidence, evidence, now) },
    issue,
    project,
    audit,
  );
  deps.log?.(
    `ChangeGuard ${issue.key}: ${roleLabel(input.role)} sign-off on v${input.version} put back`,
  );
  return 'restored';
}
