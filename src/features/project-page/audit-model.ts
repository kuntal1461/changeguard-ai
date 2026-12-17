/**
 * Audit history of one issue (T-1105, FR-26), from its stored record only: story versions with
 * their reasons, every sign-off with the code it covered and its state, "not material"
 * decisions, and the recorded follow-ups (notifications, gate overrides, stale marks, code
 * notes). Pure; all words come from shared/copy.ts. Newest first.
 */
import { roleLabel } from '../../core/summary/property-summary';
import type { AccountId, AuditType, Evidence, IsoTime, IssueRecord } from '../../core/types';
import { copy } from '../../shared/copy';

export type AuditKind =
  'version' | 'sign-off' | 'stale' | 'dismissal' | 'remediation' | 'code' | 'override' | 'other';

export interface AuditLine {
  at: IsoTime;
  kind: AuditKind;
  label: string;
  text: string;
  by?: AccountId;
}

const t = copy.audit;
const short = (sha: string) => sha.slice(0, 7);

/** "status:QA Approved" → "status QA Approved", "button" → "Sign off button", "pr:41:merged" → "PR #41 merged". */
export function howSignedOff(source: string): string {
  if (source === 'button') return 'Sign off button';
  const status = /^status:(.+)$/.exec(source);
  if (status) return `status ${status[1]}`;
  const pr = /^pr:(\d+):(\w+)$/.exec(source);
  if (pr) return `PR #${pr[1]} ${pr[2]}`;
  return source;
}

export function codeApproved(e: Evidence): string | null {
  const pr = e.codeBaseline.prs[0];
  if (pr) return copy.headline.prAt(pr.id, short(pr.headSha));
  const sha = e.codeBaseline.shas[0];
  return sha ? copy.headline.codeAt(short(sha)) : null;
}

/** Audit types already told by the structured parts of the record. */
const STRUCTURED: ReadonlySet<AuditType> = new Set(['version', 'evidence', 'reapproval']);

const KIND: Record<AuditType, AuditKind> = {
  version: 'version',
  code: 'code',
  evidence: 'sign-off',
  stale: 'stale',
  dismissal: 'dismissal',
  reapproval: 'sign-off',
  remediation: 'remediation',
  'rule-feedback': 'other',
  override: 'override',
  undo: 'other',
};

const line = (at: IsoTime, kind: AuditKind, text: string, by?: AccountId): AuditLine => ({
  at,
  kind,
  label: t.kind[kind] ?? kind,
  text,
  ...(by ? { by } : {}),
});

export function auditHistory(record: IssueRecord | undefined): AuditLine[] {
  if (!record) return [];
  const lines: AuditLine[] = [];

  for (const v of record.versions) {
    const head = v.v === 1 ? t.versionSeen(1) : t.versionChanged(v.v, v.coalescedSaves);
    lines.push(
      line(v.capturedAt, 'version', v.reason ? `${head}. ${t.reason(v.reason)}` : head, v.by),
    );
  }

  const dismissalsLogged = new Set(
    record.audit.filter((a) => a.type === 'dismissal').map((a) => a.at),
  );
  for (const e of record.evidence) {
    const role = roleLabel(e.kind);
    const state = t.signOffState[e.state] ?? e.state;
    lines.push(
      line(
        e.at,
        'sign-off',
        t.signOff(role, e.version, codeApproved(e), howSignedOff(e.source), state),
        e.by,
      ),
    );
    if (e.dismissal && !dismissalsLogged.has(e.dismissal.at)) {
      lines.push(
        line(
          e.dismissal.at,
          'dismissal',
          t.dismissed(role, e.dismissal.version, e.dismissal.reason),
          e.dismissal.by,
        ),
      );
    }
  }

  for (const a of record.audit) {
    if (STRUCTURED.has(a.type)) continue;
    lines.push(line(a.at, KIND[a.type] ?? 'other', a.detail, a.by));
  }

  return lines.sort((x, y) => y.at.localeCompare(x.at));
}
