/**
 * getCodeActivity (FR-33 to FR-35, FR-30): the linked pull requests and commits, which code
 * each sign-off covered, and which events landed after a sign-off and were material or minor.
 * Read as the user; brought up to date first.
 */
import { inBaseline } from '../core/code/baseline';
import { coveredSince } from '../core/evidence/lifecycle';
import { roleLabel } from '../core/summary/property-summary';
import type { IssueRecord } from '../core/types';
import type { TrackingDeps } from './deps';
import { codeEventCitation, issueRef, liveSignOffs, signOffCitation } from './citations';
import { currentRecord } from './open-issue';

const MAX_FILES = 20;

/** Code activity as citable plain data, newest event first. Pure. */
export function codeActivity(record: IssueRecord, siteUrl?: string) {
  const live = liveSignOffs(record);
  const events = [...record.code.events].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return {
    issue: issueRef(record.issueKey, siteUrl),
    source: record.code.source,
    ...(record.code.lastSyncedAt ? { lastSyncedAt: record.code.lastSyncedAt } : {}),
    pullRequests: record.code.prs.map((p) => ({
      id: p.id,
      title: p.title,
      state: p.state,
      headCommit: p.headSha.slice(0, 7),
      ...(p.repo ? { repo: p.repo } : {}),
      ...(p.url ? { url: p.url } : {}),
      ...(p.files ? { files: p.files.slice(0, MAX_FILES), fileCount: p.files.length } : {}),
    })),
    /** Newest first; only the last 50 are kept. */
    events: events.map((e) => ({
      ...codeEventCitation(e),
      /** Roles whose sign-off came before this event and did not cover it. */
      afterSignOffOf: [
        ...new Set(
          live
            .filter(
              (s) =>
                Date.parse(e.at) > Date.parse(coveredSince(s)) &&
                !inBaseline(s.codeBaseline, e.sha),
            )
            .map((s) => roleLabel(s.kind)),
        ),
      ],
    })),
    signOffs: live.map(signOffCitation),
  };
}

export type CodeActivity = ReturnType<typeof codeActivity>;

export async function getCodeActivity(
  deps: TrackingDeps,
  input: { issueKey: string; siteUrl?: string },
): Promise<CodeActivity> {
  return codeActivity(await currentRecord(deps, input.issueKey), input.siteUrl);
}
