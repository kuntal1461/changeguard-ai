/**
 * Link inference for commits and pull requests without an issue key (FR-43, T-1302). Scores an
 * unlinked change against candidate issues with the PRD's five signals:
 *
 * - `branch`: the branch name follows a pattern (`feature/118-x`, `pay118`, `pay_118`) or holds
 *   two words of the issue summary;
 * - `description`: the PR description names the issue (`pay-118`, `PAY 118`, `PAY_118`);
 * - `in-progress`: the author is the issue's assignee (or started work on it), the issue is in
 *   progress, and the change came after work started;
 * - `files`: the change touches a file that earlier commits or PRs of the issue touched;
 * - `message`: the commit message (or PR title) resembles the issue summary.
 *
 * Points add up to a confidence level; a person confirms or rejects every suggestion. Pure.
 */
import { words, wordSimilarity } from '../requirement/similarity';

export type LinkSignal = 'branch' | 'description' | 'in-progress' | 'files' | 'message';
export type Confidence = 'high' | 'medium' | 'low';

/** A commit or PR that named no tracked issue. */
export interface UnlinkedChange {
  sha: string;
  at: string;
  /** Commit message, or the PR title for a PR. */
  message: string;
  branch: string;
  /** Atlassian account id (Bitbucket) or user name (GitHub). */
  author?: string;
  files?: readonly string[];
  prId?: number;
  prDescription?: string;
}

export interface LinkCandidate {
  key: string;
  summary: string;
  assigneeAccountId?: string;
  /** Who started work on it (the dev-start sign-off), when recorded. */
  startedBy?: string;
  /** The issue is in an "In Progress" status category now. */
  inProgress: boolean;
  /** When work started (the dev-start sign-off), when recorded. */
  inProgressSince?: string;
  /** Files of the issue's earlier commits and PRs. */
  files: readonly string[];
}

export const SIGNAL_POINTS: Readonly<Record<LinkSignal, number>> = {
  branch: 35,
  description: 40,
  'in-progress': 15,
  files: 25,
  message: 25,
};

const ORDER: readonly LinkSignal[] = ['branch', 'description', 'in-progress', 'files', 'message'];

export function confidenceFor(score: number): Confidence | undefined {
  if (score >= 60) return 'high';
  if (score >= 35) return 'medium';
  if (score >= 20) return 'low';
  return undefined;
}

const STOP = new Set([
  'this',
  'that',
  'with',
  'from',
  'into',
  'when',
  'then',
  'than',
  'have',
  'should',
  'must',
  'will',
  'make',
  'more',
  'less',
  'some',
  'only',
  'also',
  'feature',
  'bugfix',
  'hotfix',
  'release',
  'merge',
  'branch',
]);

/** Words worth comparing: four letters or more, not filler. */
const significant = (text: string): Set<string> =>
  new Set(words(text.replace(/[-_/.]+/g, ' ')).filter((w) => w.length >= 4 && !STOP.has(w)));

const shared = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function issueParts(key: string, projectKey: string): { project: string; num: string } {
  const num = key.slice(key.lastIndexOf('-') + 1);
  return { project: projectKey, num };
}

function branchSignal(branch: string, c: LinkCandidate, projectKey: string): boolean {
  if (!branch) return false;
  const { project, num } = issueParts(c.key, projectKey);
  const prefixed = new RegExp(`(?<![A-Za-z0-9])${escape(project)}[-_ ]?${num}(?!\\d)`, 'i');
  const bare = new RegExp(`(?:^|/)${num}(?:[-_]|$)`);
  if (prefixed.test(branch) || bare.test(branch)) return true;
  return shared(significant(branch), significant(c.summary)) >= 2;
}

function descriptionSignal(text: string | undefined, c: LinkCandidate, projectKey: string) {
  if (!text) return false;
  const { project, num } = issueParts(c.key, projectKey);
  return new RegExp(`(?<![A-Za-z0-9])${escape(project)}[-_ ]?${num}(?!\\d)`, 'i').test(text);
}

function inProgressSignal(ch: UnlinkedChange, c: LinkCandidate): boolean {
  if (!ch.author || !c.inProgress) return false;
  if (ch.author !== c.assigneeAccountId && ch.author !== c.startedBy) return false;
  if (!c.inProgressSince) return true;
  const since = Date.parse(c.inProgressSince);
  const at = Date.parse(ch.at);
  return Number.isNaN(since) || Number.isNaN(at) || at >= since;
}

function filesSignal(ch: UnlinkedChange, c: LinkCandidate): boolean {
  if (!ch.files?.length || !c.files.length) return false;
  const known = new Set(c.files);
  return ch.files.some((f) => known.has(f));
}

function messageSignal(message: string, c: LinkCandidate): boolean {
  const first = message.split('\n')[0] ?? '';
  if (!first.trim()) return false;
  return (
    shared(significant(first), significant(c.summary)) >= 2 ||
    wordSimilarity(first, c.summary) >= 0.5
  );
}

export interface LinkScore {
  signals: LinkSignal[];
  score: number;
  confidence?: Confidence;
}

export function scoreLink(ch: UnlinkedChange, c: LinkCandidate, projectKey: string): LinkScore {
  const fired: Record<LinkSignal, boolean> = {
    branch: branchSignal(ch.branch, c, projectKey),
    description: descriptionSignal(ch.prDescription, c, projectKey),
    'in-progress': inProgressSignal(ch, c),
    files: filesSignal(ch, c),
    message: messageSignal(ch.message, c),
  };
  const signals = ORDER.filter((s) => fired[s]);
  const score = Math.min(
    100,
    signals.reduce((n, s) => n + SIGNAL_POINTS[s], 0),
  );
  const confidence = confidenceFor(score);
  return { signals, score, ...(confidence ? { confidence } : {}) };
}

export interface Suggestion {
  key: string;
  summary: string;
  score: number;
  confidence: Confidence;
  signals: LinkSignal[];
}

export interface ChangeSuggestions<C extends UnlinkedChange = UnlinkedChange> {
  change: C;
  suggestions: Suggestion[];
}

export const MAX_SUGGESTIONS = 3;

/**
 * `${sha}|${issueKey}` commit pairs and `${sha}#${prId}|${issueKey}` PR pairs someone rejected
 * (a PR head and a commit can share the id).
 */
export const decisionKey = (sha: string, issueKey: string, prId?: number) =>
  prId !== undefined ? `${sha}#${prId}|${issueKey}` : `${sha}|${issueKey}`;

/**
 * Best suggestions per change (at most three, highest first), skipping rejected pairs. Changes
 * without any suggestion are left out. Order of changes: newest first.
 */
export function suggestLinks<C extends UnlinkedChange>(
  changes: readonly C[],
  candidates: readonly LinkCandidate[],
  projectKey: string,
  rejected: ReadonlySet<string>,
): Array<ChangeSuggestions<C>> {
  return [...changes]
    .sort((a, b) => b.at.localeCompare(a.at))
    .flatMap((change) => {
      const suggestions = candidates
        .filter((c) => !rejected.has(decisionKey(change.sha, c.key, change.prId)))
        .flatMap((c): Suggestion[] => {
          const s = scoreLink(change, c, projectKey);
          return s.confidence
            ? [
                {
                  key: c.key,
                  summary: c.summary,
                  score: s.score,
                  confidence: s.confidence,
                  signals: s.signals,
                },
              ]
            : [];
        })
        .sort(
          (a, b) => b.score - a.score || a.key.localeCompare(b.key, undefined, { numeric: true }),
        )
        .slice(0, MAX_SUGGESTIONS);
      return suggestions.length ? [{ change, suggestions }] : [];
    });
}
