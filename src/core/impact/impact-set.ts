/**
 * Impact set (FR-13, pure part): what may need work after a change — linked tests (retest),
 * sub-tasks and child issues (review), dependent issues (check), linked Confluence pages
 * (update), linked design docs (update) and the files of linked PRs (review). Tests covering a
 * changed AC item come first; files of PRs merged on an older requirement version come first
 * among files (Step 8, R15). An issue with no linked code files gets its likely code areas
 * instead (FR-44, T-1303): file items without a PR, to check.
 * Adapters gather the links; this only orders, de-duplicates and assigns actions. Pure.
 */
import type { ImpactItem } from '../types';

interface IssueRef {
  key: string;
  title?: string;
}

export interface ImpactSources {
  tests?: ReadonlyArray<{ key: string; title?: string; covers?: readonly string[] }>;
  subtasks?: readonly IssueRef[];
  children?: readonly IssueRef[];
  dependents?: readonly IssueRef[];
  pages?: ReadonlyArray<{ pageId: string; title: string }>;
  /** Linked design docs (Confluence pages or repo files), listed as "Update" (FR-37). */
  designs?: ReadonlyArray<{ pageId?: string; path?: string; title: string }>;
  /** Linked PRs (not declined) with their file lists, when known. */
  prs?: ReadonlyArray<{ id: number; files?: readonly string[] }>;
  changedAcIds?: readonly string[];
  /**
   * PRs merged while an older requirement version was current, now materially changed
   * (Step 8 / R15). Their files come first among files; `files` here are from the merge
   * event, used when the PR's own file list is not known.
   */
  mergedOnOlderVersion?: ReadonlyArray<{ pr: number; version: number; files?: readonly string[] }>;
  /** Likely code areas from the component-to-code map; used only when no PR file is known. */
  likelyAreas?: readonly string[];
}

const withTitle = (title?: string) => (title ? { title } : {});

export function buildImpactSet(src: ImpactSources): ImpactItem[] {
  const items: ImpactItem[] = [];
  const seenKeys = new Set<string>();
  const addIssue = (
    kind: ImpactItem['kind'],
    ref: IssueRef,
    action: ImpactItem['action'],
    extra: Partial<ImpactItem> = {},
  ) => {
    if (seenKeys.has(ref.key)) return;
    seenKeys.add(ref.key);
    items.push({ kind, key: ref.key, ...withTitle(ref.title), ...extra, action });
  };

  const changed = new Set(src.changedAcIds ?? []);
  const coversChange = (t: { covers?: readonly string[] }) =>
    (t.covers ?? []).some((id) => changed.has(id));
  const tests = [...(src.tests ?? [])].sort(
    (a, b) => Number(coversChange(b)) - Number(coversChange(a)),
  );
  for (const t of tests) addIssue('test', t, 'Retest', t.covers ? { covers: [...t.covers] } : {});
  for (const s of src.subtasks ?? []) addIssue('subtask', s, 'Review');
  for (const c of src.children ?? []) addIssue('child', c, 'Review');
  for (const d of src.dependents ?? []) addIssue('dependent', d, 'Check');
  for (const p of src.pages ?? [])
    items.push({ kind: 'page', pageId: p.pageId, title: p.title, action: 'Update' });
  for (const d of src.designs ?? [])
    items.push({
      kind: 'design',
      ...(d.pageId ? { pageId: d.pageId } : {}),
      ...(d.path ? { path: d.path } : {}),
      title: d.title,
      action: 'Update',
    });

  const seenFiles = new Set<string>();
  const prFiles = new Map((src.prs ?? []).map((p) => [p.id, p.files]));
  const builtOnOlder = (src.mergedOnOlderVersion ?? []).map((m) => ({
    id: m.pr,
    files: [...(prFiles.get(m.pr) ?? []), ...(m.files ?? [])],
  }));
  for (const pr of [...builtOnOlder, ...(src.prs ?? [])]) {
    for (const path of pr.files ?? []) {
      if (seenFiles.has(path)) continue;
      seenFiles.add(path);
      items.push({ kind: 'file', path, pr: pr.id, action: 'Review' });
    }
  }
  if (!seenFiles.size)
    for (const path of new Set(src.likelyAreas ?? []))
      items.push({ kind: 'file', path, action: 'Check' });
  return items;
}
