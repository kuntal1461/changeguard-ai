/**
 * Step 6 of the change engine (FR-8, architecture.md "Step 6: link"): a commit, branch or PR
 * belongs to an issue when its key appears in the branch name, commit message or PR title.
 * Only known project keys count, so "UTF-8" or "SHA-256" never match. Keys must be upper-case
 * in messages and titles (as in Jira's development integration); branches match in any case. Pure.
 */

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Issue keys in `text` for the given projects, in order of first appearance, de-duplicated. */
export function findIssueKeys(
  text: string,
  projectKeys: readonly string[],
  opts: { anyCase?: boolean } = {},
): string[] {
  if (!text || projectKeys.length === 0) return [];
  const projects = [...projectKeys]
    .sort((a, b) => b.length - a.length)
    .map(escape)
    .join('|');
  const re = new RegExp(
    `(?<![A-Za-z0-9])(${projects})-([1-9]\\d*)(?!\\d)`,
    opts.anyCase ? 'gi' : 'g',
  );
  const seen = new Set<string>();
  for (const m of text.matchAll(re)) seen.add(`${m[1]!.toUpperCase()}-${m[2]}`);
  return [...seen];
}

export interface LinkSources {
  branch?: string;
  message?: string;
  prTitle?: string;
}

/** Every issue key a code event refers to, from branch, message and PR title. */
export function issueKeysFor(src: LinkSources, projectKeys: readonly string[]): string[] {
  const keys = [
    ...findIssueKeys(src.branch ?? '', projectKeys, { anyCase: true }),
    ...findIssueKeys(src.message ?? '', projectKeys),
    ...findIssueKeys(src.prTitle ?? '', projectKeys),
  ];
  return [...new Set(keys)];
}
