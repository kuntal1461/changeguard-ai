/**
 * Data for the CSV audit export of one fix version (T-1106, FR-27): every issue in the version
 * that the viewer can see (JQL as the user), with its stored record. The feature turns this
 * into CSV text; nothing is written.
 */
import { jqlString, type JiraSearchPort } from '../adapters/jira/search';
import type { RecordStore } from '../adapters/storage/records';
import { loadRecords, type Hit } from './get-release-readiness';

export const MAX_EXPORT_ISSUES = 500;

export interface VersionExportDeps {
  /** Must act as the viewing user (asUser). */
  search: JiraSearchPort;
  records: Pick<RecordStore, 'load'>;
  log?(message: string): void;
}

export interface VersionExport {
  version: string;
  hits: Hit[];
  truncated: boolean;
}

export const versionJql = (projectKey: string, version: string) =>
  `project = ${jqlString(projectKey)} AND fixVersion = ${jqlString(version)} ORDER BY key ASC`;

export async function getVersionExport(
  deps: VersionExportDeps,
  projectKey: string,
  version: string,
): Promise<VersionExport> {
  const found = await deps.search.search(versionJql(projectKey, version), MAX_EXPORT_ISSUES);
  return {
    version,
    hits: await loadRecords(deps.records, projectKey, found.issues, deps.log),
    truncated: found.truncated,
  };
}
