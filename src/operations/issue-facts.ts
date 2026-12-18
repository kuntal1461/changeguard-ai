/** Issue data from Jira + the stored record → the facts the engine reads at assessment time. */
import type { IssueData } from '../adapters/jira/issues';
import type { IssueFacts } from '../core/assess';
import type { Echo, IssueRecord } from '../core/types';

/** A test: a Test issue type, a test link type, or a title starting "Test:" / "[Test]" (plain sites). */
const isTest = (l: IssueData['links'][number]) =>
  /test/i.test(l.issueType) ||
  /test/i.test(l.relation) ||
  /^\s*(\[test\]|test\s*:)/i.test(l.title ?? '');
/** This issue blocks / is depended on by the other issue → the other issue depends on it. */
const isDependent = (l: IssueData['links'][number]) =>
  /^(blocks|is depended on by|is required by)$/i.test(l.relation.trim());

/**
 * `echoes` replaces the stored echoes (the echo worker passes what it just found).
 * `likelyAreas`: code areas from the component-to-code map, for an issue with no linked code (T-1303).
 */
export function issueFacts(
  issue: IssueData,
  record: IssueRecord,
  echoes: readonly Echo[] = record.assessment?.echoes ?? [],
  likelyAreas: readonly string[] = [],
): IssueFacts {
  const tests = issue.links
    .filter(isTest)
    .map((l) => ({ key: l.key, ...(l.title ? { title: l.title } : {}) }));
  const dependents = issue.links
    .filter((l) => !isTest(l) && isDependent(l))
    .map((l) => ({ key: l.key, ...(l.title ? { title: l.title } : {}) }));
  return {
    status: issue.status,
    fixVersions: issue.fixVersions,
    linkedTests: tests,
    echoes: [...echoes],
    related: {
      tests,
      subtasks: issue.subtasks,
      dependents,
      prs: record.code.prs
        .filter((p) => p.state !== 'DECLINED')
        .map((p) => ({ id: p.id, ...(p.files ? { files: p.files } : {}) })),
      ...(likelyAreas.length ? { likelyAreas: [...likelyAreas] } : {}),
    },
  };
}
