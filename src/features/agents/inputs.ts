/**
 * Reading Rovo action / MCP tool inputs. Inputs are written by a language model, so each one
 * is checked; the acting user always comes from the context, never from the inputs. Pure.
 */
import type { Band, DriftType } from '../../core/types';
import { BANDS, DRIFT_TYPES } from '../../operations/list-stale-approvals';
import { copy } from '../../shared/copy';

const e = copy.agent.errors;

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/** What Jira passes along when the chat is opened from an issue. */
interface ActionContext {
  cloudId?: string;
  jira?: { url?: string; issueKey?: string; projectKey?: string };
  confluence?: { url?: string };
}

const actionContext = (payload: unknown): ActionContext =>
  ((payload as { context?: ActionContext } | undefined)?.context ?? {}) as ActionContext;

const field = (payload: unknown, name: string): unknown =>
  (payload as Record<string, unknown> | undefined)?.[name];

const text = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : undefined;

const ISSUE_KEY = /^[A-Z][A-Z0-9_]{0,19}-[1-9][0-9]{0,9}$/;
const PROJECT_KEY = /^[A-Z][A-Z0-9_]{0,19}$/;

/** The issue key from the inputs, else from the issue the chat was opened on. */
export function issueKeyFrom(payload: unknown): Parsed<string> {
  const raw = text(field(payload, 'issueKey')) ?? text(actionContext(payload).jira?.issueKey);
  const key = raw?.toUpperCase();
  return key && ISSUE_KEY.test(key) ? { ok: true, value: key } : { ok: false, error: e.issueKey };
}

/** The project key from the inputs, else from the open issue's project. */
export function projectKeyFrom(payload: unknown): Parsed<string> {
  const raw = text(field(payload, 'projectKey')) ?? text(actionContext(payload).jira?.projectKey);
  const key = raw?.toUpperCase();
  return key && PROJECT_KEY.test(key)
    ? { ok: true, value: key }
    : { ok: false, error: e.projectKey };
}

export function bandFrom(payload: unknown): Parsed<Band | undefined> {
  const raw = text(field(payload, 'band'));
  if (!raw) return { ok: true, value: undefined };
  const band = BANDS.find((b) => b.toLowerCase() === raw.toLowerCase());
  return band ? { ok: true, value: band } : { ok: false, error: e.band };
}

export function driftTypeFrom(payload: unknown): Parsed<DriftType | undefined> {
  const raw = text(field(payload, 'driftType'));
  if (!raw) return { ok: true, value: undefined };
  const drift = DRIFT_TYPES.find((d) => raw.toLowerCase().startsWith(d));
  return drift ? { ok: true, value: drift } : { ok: false, error: e.driftType };
}

export function fixVersionFrom(payload: unknown): Parsed<string | undefined> {
  const raw = text(field(payload, 'fixVersion'));
  if (!raw) return { ok: true, value: undefined };
  return raw.length < 100 ? { ok: true, value: raw } : { ok: false, error: e.fixVersion };
}

/** A boolean input; models sometimes send "true"/"yes" as text. */
export function flagFrom(payload: unknown, name: string, fallback: boolean): boolean {
  const v = field(payload, name);
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    if (['true', 'yes', 'y', '1'].includes(s)) return true;
    if (['false', 'no', 'n', '0'].includes(s)) return false;
  }
  return fallback;
}

/** "https://site.atlassian.net" from the issue or page URL in the context, if present. */
export function siteUrlFrom(payload: unknown): string | undefined {
  const ctx = actionContext(payload);
  const url = ctx.jira?.url ?? ctx.confluence?.url;
  if (!url) return undefined;
  try {
    const origin = new URL(url).origin;
    return origin.startsWith('https://') ? origin : undefined;
  } catch {
    return undefined;
  }
}

/** The site's cloud id from the action context, for Teamwork Graph (T-0408); else undefined. */
export function cloudIdFrom(payload: unknown): string | undefined {
  const id = actionContext(payload).cloudId;
  return typeof id === 'string' && /^[\w-]{1,64}$/.test(id) ? id : undefined;
}

/** The signed-in user from the function context. */
export function accountIdFrom(context: unknown): string | undefined {
  const trusted = context as { accountId?: unknown; principal?: { accountId?: unknown } } | undefined;
  const id = trusted?.principal?.accountId ?? trusted?.accountId;
  return typeof id === 'string' && id ? id : undefined;
}
