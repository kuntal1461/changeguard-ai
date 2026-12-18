/**
 * Code baseline (FR-7, FR-9): what code a piece of evidence covered — linked PRs (not
 * declined) with their head SHAs, plus the newest linked commit per branch. Pure.
 */
import type { CodeBaseline, CodeEvent, CodeState, IsoTime } from '../types';
import { shaMatch } from './sha';

/** PR events that move a PR's head commit. */
const HEAD_EVENTS: ReadonlySet<CodeEvent['type']> = new Set(['pr-opened', 'pr-updated']);

/**
 * The baseline now, or — with `asOf` — as it was at that time (a sign-off read late from the
 * history): only code events at or before `asOf` count. A PR's head is then its newest
 * opened/updated event by that time; a PR whose head events all came later (opened or moved
 * after) is left out, so those later commits count as new. A PR with no head events at all
 * keeps its current head (nothing says it moved).
 *
 * Event times are commit/PR times, not when the code reached ChangeGuard. With `lateWindowMs`,
 * when code was synced after `asOf` (a push arrived after the sign-off), events timed within
 * that window before `asOf` may have arrived after it: they count as after the sign-off (errs
 * towards stale).
 */
export function captureBaseline(code: CodeState, asOf?: IsoTime, lateWindowMs = 0): CodeBaseline {
  const signedAt = asOf !== undefined ? Date.parse(asOf) : Number.NaN;
  const syncedAt = code.lastSyncedAt !== undefined ? Date.parse(code.lastSyncedAt) : Number.NaN;
  const syncedAfter = !Number.isNaN(signedAt) && !Number.isNaN(syncedAt) && syncedAt > signedAt;
  const cutoff = syncedAfter ? signedAt - Math.max(0, lateWindowMs) : signedAt;
  const known = (e: CodeEvent) => Number.isNaN(cutoff) || Date.parse(e.at) <= cutoff;
  const events = code.events.filter(known);

  const prs = code.prs
    .filter((pr) => pr.state !== 'DECLINED')
    .flatMap((pr) => {
      if (Number.isNaN(cutoff)) return [{ id: pr.id, headSha: pr.headSha }];
      const heads = code.events.filter((e) => e.prId === pr.id && HEAD_EVENTS.has(e.type));
      if (!heads.length) return [{ id: pr.id, headSha: pr.headSha }];
      const then = heads
        .filter(known)
        .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
        .at(-1);
      return then ? [{ id: pr.id, headSha: then.sha }] : [];
    })
    .sort((a, b) => a.id - b.id);

  const newestPerBranch = new Map<string, { sha: string; at: number }>();
  for (const e of events) {
    if (!e.branch) continue;
    const at = Date.parse(e.at);
    const current = newestPerBranch.get(e.branch);
    if (!current || at > current.at) newestPerBranch.set(e.branch, { sha: e.sha, at });
  }
  const shas = [...new Set([...newestPerBranch.values()].map((v) => v.sha))].sort();
  return { shas, prs };
}

/** True when the commit is a branch head or PR head the evidence already covered. */
export const inBaseline = (baseline: CodeBaseline, sha: string): boolean =>
  baseline.shas.some((s) => shaMatch(s, sha)) ||
  baseline.prs.some((pr) => shaMatch(pr.headSha, sha));
