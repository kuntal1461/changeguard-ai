/**
 * Backend for the project page (T-1101, T-1102, T-1105, T-1106, the gate override of T-1104,
 * the code connection tab of T-1301/T-1302, the sign-off pack of T-1204 and the release notes
 * draft of T-1205) and the demo tab of T-1602. Runs as the viewing user (asUser): Jira search, issue reads and the admin check are
 * theirs. The project comes from the Forge context and the account id from the resolver
 * context, never from the payload.
 */
import Resolver from '@forge/resolver';
import { getReleaseReadiness, type Readiness } from '../../operations/get-release-readiness';
import { confirmLink, rejectLink, type LinkDecisionResult } from '../../operations/decide-link';
import { getCodeConnection, type CodeConnectionView } from '../../operations/get-code-connection';
import { getStoredRecord } from '../../operations/get-stored-record';
import { getVersionExport, MAX_EXPORT_ISSUES } from '../../operations/get-version-export';
import { overrideReleaseGate, type OverrideResult } from '../../operations/override-release-gate';
import { simulatePush, type SimulatePushResult } from '../../operations/simulate-push';
import {
  getDemoStatus,
  useDemoData,
  type DemoSummary,
  type UseDemoResult,
} from '../../operations/use-demo-data';
import {
  codeConnectionDeps,
  demoDeps,
  linkDecisionDeps,
  projectPageDeps,
} from '../../operations/production-deps';
import { auditHistory, type AuditLine } from './audit-model';
import { auditCsv } from './export-csv';
import { releaseNotesDraft } from './release-notes';
import { releasePackCsv } from './release-pack';

export type ReadinessResponse = { ok: true; readiness: Readiness } | { ok: false };
export type AuditResponse = { ok: true; key: string; lines: AuditLine[] } | { ok: false };
export type CsvResponse =
  | { ok: true; version: string; text: string; rows: number; truncated: boolean; limit: number }
  | { ok: false; reason?: 'missing-version' };
export type OverrideResponse = OverrideResult | { ok: false; reason: 'unavailable' };
export type ConnectionResponse = { ok: true; view: CodeConnectionView } | { ok: false };
export type LinkDecisionResponse = LinkDecisionResult;
export type DemoStatusResponse =
  ({ ok: true; admin: boolean; projectKey: string } & DemoSummary) | { ok: false };
export type UseDemoResponse = UseDemoResult | { ok: false; reason: 'unavailable' };
export type SimulatePushResponse = SimulatePushResult | { ok: false; reason: 'unavailable' };
export type NotesResponse =
  { ok: true; version: string; text: string; truncated: boolean } | { ok: false };

interface Ctx {
  accountId?: unknown;
  extension?: { project?: { key?: unknown } };
}

export function projectKeyFrom(context: unknown): string | undefined {
  const key = (context as Ctx | undefined)?.extension?.project?.key;
  return typeof key === 'string' && key ? key : undefined;
}

const str = (x: unknown, max = 255): string | undefined =>
  typeof x === 'string' && x.trim() && x.length <= max ? x.trim() : undefined;

export async function loadReadiness(context: unknown): Promise<ReadinessResponse> {
  const projectKey = projectKeyFrom(context);
  if (!projectKey) return { ok: false };
  try {
    return { ok: true, readiness: await getReleaseReadiness(projectPageDeps(), projectKey) };
  } catch (err) {
    console.error(`ChangeGuard project page: could not load ${projectKey}`, err);
    return { ok: false };
  }
}

export async function loadAudit(context: unknown, payload: unknown): Promise<AuditResponse> {
  const projectKey = projectKeyFrom(context);
  const issueId = str((payload as { issueId?: unknown } | undefined)?.issueId, 32);
  if (!projectKey || !issueId || !/^\d+$/.test(issueId)) return { ok: false };
  try {
    // Reads the issue as the user first, so someone who cannot open it gets nothing.
    const record = await getStoredRecord(projectPageDeps(), issueId);
    if (!record || record.projectKey !== projectKey) return { ok: false };
    return { ok: true, key: record.issueKey, lines: auditHistory(record) };
  } catch (err) {
    console.error(`ChangeGuard project page: could not load history of ${issueId}`, err);
    return { ok: false };
  }
}

export async function buildCsv(context: unknown, payload: unknown): Promise<CsvResponse> {
  const projectKey = projectKeyFrom(context);
  const version = str((payload as { version?: unknown } | undefined)?.version);
  if (!projectKey) return { ok: false };
  if (!version) return { ok: false, reason: 'missing-version' };
  try {
    const data = await getVersionExport(projectPageDeps(), projectKey, version);
    const { text, rows } = auditCsv(data.hits);
    return { ok: true, version, text, rows, truncated: data.truncated, limit: MAX_EXPORT_ISSUES };
  } catch (err) {
    console.error(`ChangeGuard project page: could not export ${projectKey} ${version}`, err);
    return { ok: false };
  }
}

export async function giveOverride(context: unknown, payload: unknown): Promise<OverrideResponse> {
  const projectKey = projectKeyFrom(context);
  const accountId = (context as Ctx | undefined)?.accountId;
  const body = payload as { issueId?: unknown; reason?: unknown } | undefined;
  const issueId = str(body?.issueId, 32);
  if (!projectKey || typeof accountId !== 'string' || !accountId || !issueId) {
    return { ok: false, reason: 'unavailable' };
  }
  try {
    return await overrideReleaseGate(projectPageDeps(), {
      projectKey,
      issueId,
      accountId,
      reason: body?.reason,
    });
  } catch (err) {
    console.error(`ChangeGuard project page: could not save the override for ${issueId}`, err);
    return { ok: false, reason: 'unavailable' };
  }
}

export async function buildSignOffPack(context: unknown, payload: unknown): Promise<CsvResponse> {
  const projectKey = projectKeyFrom(context);
  const version = str((payload as { version?: unknown } | undefined)?.version);
  if (!projectKey || !version) return { ok: false };
  try {
    const data = await getVersionExport(projectPageDeps(), projectKey, version);
    const { text, rows } = releasePackCsv(data.hits);
    return { ok: true, version, text, rows, truncated: data.truncated, limit: MAX_EXPORT_ISSUES };
  } catch (err) {
    console.error(`ChangeGuard project page: could not build the pack for ${version}`, err);
    return { ok: false };
  }
}

export async function draftNotes(context: unknown, payload: unknown): Promise<NotesResponse> {
  const projectKey = projectKeyFrom(context);
  const version = str((payload as { version?: unknown } | undefined)?.version);
  if (!projectKey || !version) return { ok: false };
  try {
    const data = await getVersionExport(projectPageDeps(), projectKey, version);
    const text = releaseNotesDraft(
      version,
      data.hits,
      data.truncated ? MAX_EXPORT_ISSUES : undefined,
    );
    return { ok: true, version, text, truncated: data.truncated };
  } catch (err) {
    console.error(`ChangeGuard project page: could not draft notes for ${version}`, err);
    return { ok: false };
  }
}

export async function loadConnection(context: unknown): Promise<ConnectionResponse> {
  const projectKey = projectKeyFrom(context);
  if (!projectKey) return { ok: false };
  try {
    return { ok: true, view: await getCodeConnection(codeConnectionDeps(), projectKey) };
  } catch (err) {
    console.error(`ChangeGuard project page: could not load the code connection`, err);
    return { ok: false };
  }
}

export async function decideLink(
  context: unknown,
  payload: unknown,
  decision: 'confirm' | 'reject',
): Promise<LinkDecisionResponse> {
  const projectKey = projectKeyFrom(context);
  const accountId = (context as Ctx | undefined)?.accountId;
  const body = payload as
    { repo?: unknown; sha?: unknown; issueKey?: unknown; prId?: unknown } | undefined;
  if (!projectKey || typeof accountId !== 'string' || !accountId)
    return { ok: false, reason: 'invalid' };
  const input = {
    projectKey,
    accountId,
    repo: body?.repo,
    sha: body?.sha,
    issueKey: body?.issueKey,
    ...(body?.prId !== undefined && body.prId !== null ? { prId: body.prId } : {}),
  };
  try {
    const deps = linkDecisionDeps();
    return decision === 'confirm' ? await confirmLink(deps, input) : await rejectLink(deps, input);
  } catch (err) {
    console.error(`ChangeGuard project page: could not ${decision} a link`, err);
    return { ok: false, reason: 'unavailable' };
  }
}

const accountOf = (context: unknown): string | undefined => {
  const id = (context as Ctx | undefined)?.accountId;
  return typeof id === 'string' && id ? id : undefined;
};

/** Demo tab (T-1602): is the viewer a project admin, and how far the demo data got. */
export async function loadDemo(context: unknown): Promise<DemoStatusResponse> {
  const projectKey = projectKeyFrom(context);
  if (!projectKey) return { ok: false };
  try {
    return { ok: true, projectKey, ...(await getDemoStatus(demoDeps(), projectKey)) };
  } catch (err) {
    console.error(`ChangeGuard project page: could not load the demo status`, err);
    return { ok: false };
  }
}

/** "Use demo data": admins only (checked in the operation), after the dialog's confirmation. */
export async function runDemo(context: unknown, payload: unknown): Promise<UseDemoResponse> {
  const projectKey = projectKeyFrom(context);
  const accountId = accountOf(context);
  if (!projectKey || !accountId) return { ok: false, reason: 'unavailable' };
  try {
    return await useDemoData(demoDeps(), {
      projectKey,
      accountId,
      confirmed: (payload as { confirmed?: unknown } | undefined)?.confirmed,
    });
  } catch (err) {
    console.error(`ChangeGuard project page: could not build the demo data`, err);
    return { ok: false, reason: 'unavailable' };
  }
}

/** "Simulate a push": admins only (checked in the operation). */
export async function runSimulatedPush(context: unknown): Promise<SimulatePushResponse> {
  const projectKey = projectKeyFrom(context);
  if (!projectKey || !accountOf(context)) return { ok: false, reason: 'unavailable' };
  try {
    return await simulatePush(demoDeps(), { projectKey });
  } catch (err) {
    console.error(`ChangeGuard project page: could not simulate a push`, err);
    return { ok: false, reason: 'unavailable' };
  }
}

const resolver = new Resolver();

resolver.define('getReadiness', ({ context }) => loadReadiness(context));
resolver.define('getAudit', ({ context, payload }) => loadAudit(context, payload));
resolver.define('exportCsv', ({ context, payload }) => buildCsv(context, payload));
resolver.define('overrideGate', ({ context, payload }) => giveOverride(context, payload));
resolver.define('exportSignOffPack', ({ context, payload }) => buildSignOffPack(context, payload));
resolver.define('draftReleaseNotes', ({ context, payload }) => draftNotes(context, payload));
resolver.define('getConnection', ({ context }) => loadConnection(context));
resolver.define('confirmLink', ({ context, payload }) => decideLink(context, payload, 'confirm'));
resolver.define('rejectLink', ({ context, payload }) => decideLink(context, payload, 'reject'));

resolver.define('getDemo', ({ context }) => loadDemo(context));
resolver.define('useDemoData', ({ context, payload }) => runDemo(context, payload));
resolver.define('simulatePush', ({ context }) => runSimulatedPush(context));

export const projectResolver = resolver.getDefinitions();
