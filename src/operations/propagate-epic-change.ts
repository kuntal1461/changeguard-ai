/**
 * Hierarchy propagation (FR-16, T-0506): after a material change to an epic, mark the sign-offs
 * on its children "possibly stale" (amber). Called from the issue trigger path only, as the app
 * (deps.hierarchy is set by productionDeps('app')). Children are found with JQL `parent = KEY`
 * (falls back to `"Epic Link" = KEY` where `parent` is not supported). Only children ChangeGuard
 * already tracks are touched, and only their stored record: no Jira write. Idempotent per epic
 * version through core/evidence/propagation.ts.
 */
import { jqlString, type JiraSearchPort, type SearchedIssue } from '../adapters/jira/search';
import type { RecordStore } from '../adapters/storage/records';
import { epicChangeFrom, isEpic, markPossiblyStale } from '../core/evidence/propagation';
import { roleLabel } from '../core/summary/property-summary';
import type { IsoTime, IssueRecord } from '../core/types';
import { copy } from '../shared/copy';

/** At most this many children are checked per epic change. */
export const MAX_CHILDREN = 100;

export interface HierarchyDeps {
  /** JQL search as the app. */
  search: JiraSearchPort;
  records: RecordStore;
  now(): IsoTime;
  log?(message: string): void;
}

export interface PropagationResult {
  /** Child issue keys whose sign-offs were marked. */
  marked: string[];
  /** How many children were found. */
  children: number;
}

const NOTHING: PropagationResult = { marked: [], children: 0 };

async function childrenOf(deps: HierarchyDeps, epicKey: string): Promise<SearchedIssue[]> {
  try {
    return (await deps.search.search(`parent = ${jqlString(epicKey)}`, MAX_CHILDREN)).issues;
  } catch (err) {
    deps.log?.(`ChangeGuard ${epicKey}: parent search failed, trying Epic Link (${String(err)})`);
    return (await deps.search.search(`"Epic Link" = ${jqlString(epicKey)}`, MAX_CHILDREN)).issues;
  }
}

export async function propagateEpicChange(
  deps: HierarchyDeps,
  epic: IssueRecord,
  issueType: string,
): Promise<PropagationResult> {
  if (!isEpic(issueType)) return NOTHING;
  const change = epicChangeFrom(epic.issueKey, epic.versions);
  if (!change) return NOTHING;

  const children = await childrenOf(deps, epic.issueKey);
  const marked: string[] = [];
  for (const child of children) {
    const projectKey = child.key.split('-')[0] ?? '';
    const record = await deps.records.load(projectKey, child.id);
    if (!record) continue;
    const result = markPossiblyStale(record.evidence, change);
    if (!result.marked.length) continue;
    const roles = [...new Set(result.marked.map((e) => roleLabel(e.kind)))];
    await deps.records.save({
      ...record,
      evidence: result.evidence,
      audit: [
        ...record.audit,
        {
          at: deps.now(),
          type: 'stale',
          detail: copy.hierarchy.audit(roles, change.parentKey, change.version),
        },
      ],
    });
    marked.push(child.key);
  }
  if (marked.length)
    deps.log?.(`ChangeGuard ${epic.issueKey}: v${change.version} marked ${marked.join(', ')}`);
  return { marked, children: children.length };
}
