/**
 * Code baseline (FR-7, FR-9): what code a piece of evidence covered — linked PRs (not
 * declined) with their head SHAs, plus the newest linked commit per branch. Pure.
 */
import type { CodeBaseline, CodeState } from '../types';
import { shaMatch } from './sha';

export function captureBaseline(code: CodeState): CodeBaseline {
  const prs = code.prs
    .filter((pr) => pr.state !== 'DECLINED')
    .map((pr) => ({ id: pr.id, headSha: pr.headSha }))
    .sort((a, b) => a.id - b.id);

  const newestPerBranch = new Map<string, { sha: string; at: number }>();
  for (const e of code.events) {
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
