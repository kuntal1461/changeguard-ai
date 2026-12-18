/**
 * Teamwork Graph cross-check (T-0408): commits linked to the issue in the graph that no webhook
 * delivered. The graph gives no file lists, so they count as material (PRD fallback). A commit
 * already known (prefix match, 7+ chars) or without a readable time is skipped. Pure.
 */
import type { CodeEvent } from '../types';
import type { PathSettings } from './code-drift';
import { classifyFiles } from './paths';
import { shaMatch } from './sha';

/** One commit as the graph reports it. */
export interface GraphCommitFact {
  sha: string;
  at?: string;
  message?: string;
}

export function missedCommits(
  events: readonly CodeEvent[],
  commits: readonly GraphCommitFact[],
  paths: PathSettings,
): CodeEvent[] {
  const added: CodeEvent[] = [];
  const known = (sha: string) =>
    events.some((e) => shaMatch(e.sha, sha)) || added.some((e) => shaMatch(e.sha, sha));
  for (const c of commits) {
    const sha = c.sha.trim().toLowerCase();
    const at = c.at ? Date.parse(c.at) : Number.NaN;
    if (sha.length < 7 || Number.isNaN(at) || known(sha)) continue;
    const files = classifyFiles(undefined, paths.minorPaths, paths.highRiskPaths);
    added.push({
      at: new Date(at).toISOString(),
      type: 'push',
      sha,
      ...(c.message ? { message: c.message.split('\n')[0] ?? '' } : {}),
      class: files.class,
      highRisk: files.highRisk,
    });
  }
  return added.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
