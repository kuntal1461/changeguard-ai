/**
 * Backend for the project page (T-1101, T-1102, T-1105, T-1106, and the gate override of
 * T-1104). Runs as the viewing user (asUser): Jira search, issue reads and the admin check are
 * theirs. The project comes from the Forge context and the account id from the resolver
 * context, never from the payload.
 */
import Resolver from '@forge/resolver';
import { getReleaseReadiness, type Readiness } from '../../operations/get-release-readiness';
import { getStoredRecord } from '../../operations/get-stored-record';
import { getVersionExport, MAX_EXPORT_ISSUES } from '../../operations/get-version-export';
import { overrideReleaseGate, type OverrideResult } from '../../operations/override-release-gate';
import { projectPageDeps } from '../../operations/production-deps';
import { auditHistory, type AuditLine } from './audit-model';
import { auditCsv } from './export-csv';

export type ReadinessResponse = { ok: true; readiness: Readiness } | { ok: false };
export type AuditResponse = { ok: true; key: string; lines: AuditLine[] } | { ok: false };
export type CsvResponse =
  | { ok: true; version: string; text: string; rows: number; truncated: boolean; limit: number }
  | { ok: false };
export type OverrideResponse = OverrideResult | { ok: false; reason: 'unavailable' };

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
  if (!projectKey || !version) return { ok: false };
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

const resolver = new Resolver();

resolver.define('getReadiness', ({ context }) => loadReadiness(context));
resolver.define('getAudit', ({ context, payload }) => loadAudit(context, payload));
resolver.define('exportCsv', ({ context, payload }) => buildCsv(context, payload));
resolver.define('overrideGate', ({ context, payload }) => giveOverride(context, payload));

export const projectResolver = resolver.getDefinitions();
