/**
 * Code connection bookkeeping shared by the webhook (record-code-event), a confirmed link
 * suggestion (decide-link) and re-assessment (refresh-issue): repository health (T-1301),
 * unlinked commits and PRs (T-1302) and the component-to-code map (T-1303). Failures here are
 * logged and never stop the code event itself from being recorded.
 */
import type { CodeConnectionStore, StoredUnlinked } from '../adapters/storage/code-connection';
import { learnAreas, likelyAreas } from '../core/code/code-areas';
import { noteDelivery, type RecentCommit } from '../core/code/connection-health';
import { normaliseList } from '../core/requirement/normalise';
import type { IssueRecord } from '../core/types';

/** The issue's components, from the newest stored story version, else from Jira's raw field. */
export function componentsOf(record: IssueRecord | undefined, raw?: unknown): string[] {
  const latest = record?.versions[record.versions.length - 1]?.fields?.components;
  if (Array.isArray(latest) && latest.length) return [...latest];
  return normaliseList(raw);
}

export interface DeliveryActivity {
  repo: string;
  host: 'github' | 'bitbucket';
  at: string;
  commits: RecentCommit[];
  unlinked: StoredUnlinked[];
  /** Per project: what to learn for the component-to-code map. */
  learned: Array<{ projectKey: string; components: string[]; files: string[] }>;
}

export async function noteActivity(
  store: CodeConnectionStore,
  a: DeliveryActivity,
  log?: (message: string) => void,
): Promise<void> {
  try {
    if (a.repo)
      await store.updateRepo(a.repo, (prev) =>
        noteDelivery(prev, { repo: a.repo, host: a.host, at: a.at, commits: a.commits }),
      );
    // A commit already counted as linked (in any delivery) is never offered as unlinked.
    const linked = new Set(
      ((await store.repos()).find((r) => r.repo === a.repo)?.recent ?? [])
        .filter((c) => c.linked)
        .map((c) => c.sha),
    );
    await store.addUnlinked(a.unlinked.filter((u) => u.pr || !linked.has(u.sha)));
    for (const c of a.commits) if (c.linked) await store.removeUnlinked(a.repo, c.sha);
    const byProject = new Map<string, Array<{ components: string[]; files: string[] }>>();
    for (const l of a.learned)
      if (l.components.length && l.files.length)
        byProject.set(l.projectKey, [...(byProject.get(l.projectKey) ?? []), l]);
    for (const [projectKey, items] of byProject) {
      let map = await store.areas(projectKey);
      for (const l of items) map = learnAreas(map, l.components, a.repo, l.files);
      await store.saveAreas(projectKey, map);
    }
  } catch (err) {
    log?.(`ChangeGuard webhook: code connection not updated (${String(err)})`);
  }
}

/** Likely code areas for an issue with no linked code; empty when it has some or nothing is known. */
export async function likelyAreasFor(
  store: CodeConnectionStore | undefined,
  record: IssueRecord,
  log?: (message: string) => void,
): Promise<string[]> {
  if (!store || record.code.events.length || record.code.prs.length) return [];
  const components = componentsOf(record);
  if (!components.length) return [];
  try {
    return likelyAreas(await store.areas(record.projectKey), components);
  } catch (err) {
    log?.(`ChangeGuard ${record.issueKey}: code areas not read (${String(err)})`);
    return [];
  }
}
