import { JiraError } from '../adapters/jira/client';
import type { JiraIssuesPort } from '../adapters/jira/issues';
import type { ConfigStore } from '../adapters/storage/config';
import type { RecordStore } from '../adapters/storage/records';
import { inBaseline } from '../core/code/baseline';
import { classifyFiles } from '../core/code/paths';
import { shaMatch } from '../core/code/sha';

export type MergeQaVerdict = 'retest' | 'no-retest' | 'unknown';

export interface MergeQaRequest {
  issueKeys: string[];
  headSha: string;
  files?: string[];
}

interface MergeQaDeps {
  jira: Pick<JiraIssuesPort, 'getIssue'>;
  records: Pick<RecordStore, 'load'>;
  config: Pick<ConfigStore, 'getProject'>;
  /** Failure log: issue key and status only, never Jira or storage text. */
  log?: (message: string) => void;
}

/**
 * Read-only pre-merge check. Only projects explicitly authorized for Bitbucket are queried.
 * The read runs as the app, so issue security is enforced here: an issue with a security level,
 * one that does not exist, one without a record and one without QA sign-off all answer
 * 'unknown', so the reply cannot tell them apart.
 */
export async function checkMergeQa(
  deps: MergeQaDeps,
  input: MergeQaRequest,
  allowedProjects: ReadonlySet<string>,
): Promise<Record<string, MergeQaVerdict>> {
  const assess = async (key: string): Promise<MergeQaVerdict> => {
    const project = key.split('-')[0]!;
    if (!allowedProjects.has(project)) return 'unknown';
    try {
      const issue = await deps.jira.getIssue(key);
      // Reject moved issues instead of exposing status from another project.
      if (issue.key !== key || issue.projectKey !== project || issue.restricted !== false)
        return 'unknown';
      const record = await deps.records.load(project, issue.id);
      if (!record || !record.versions.length) return 'unknown';
      const qa = record.evidence.filter((e) => e.kind === 'qa' && e.state !== 'superseded');
      if (!qa.length) return 'unknown';
      if (qa.some((e) => e.state !== 'valid')) return 'retest';
      const settings = await deps.config.getProject(project);
      if (classifyFiles(input.files, settings.minorPaths, settings.highRiskPaths).class === 'minor')
        return 'no-retest';
      // A merge of an already-approved PR head is not implementation drift.
      return qa.every((e) => {
        if (inBaseline(e.codeBaseline, input.headSha)) return true;
        // A recorded dismissal may also cover this exact head.
        return (
          e.dismissal &&
          record.code.events.some(
            (event) =>
              shaMatch(event.sha, input.headSha) &&
              Date.parse(event.at) <= Date.parse(e.dismissal!.at),
          )
        );
      })
        ? 'no-retest'
        : 'retest';
    } catch (error) {
      const status = error instanceof JiraError ? String(error.status) : 'error';
      deps.log?.(`merge-qa-check: ${key} unavailable (${status})`);
      return 'unknown';
    }
  };
  return Object.fromEntries(
    await Promise.all(input.issueKeys.map(async (key) => [key, await assess(key)])),
  );
}
