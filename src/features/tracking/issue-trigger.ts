/**
 * Forge trigger on avi:jira:created:issue / avi:jira:updated:issue (T-0206, T-0502).
 * Runs as the app; the manifest's `ignoreSelf` filter drops events the app caused itself.
 * While "Use demo data" is running (it edits as the user, so `ignoreSelf` lets those events
 * through), issues labelled `changeguard-demo` are skipped: the demo records them itself.
 */
import { isDemoIssueDuringRun } from '../../operations/demo-guard';
import { recordRequirementChange } from '../../operations/record-requirement-change';
import { demoGuardDeps, productionDeps } from '../../operations/production-deps';
import type { ChangelogItem } from '../../core/evidence/status-map';

export interface JiraIssueEvent {
  issue?: {
    id?: string;
    key?: string;
    fields?: { labels?: unknown; project?: { key?: unknown } };
  };
  atlassianId?: string;
  user?: { accountId?: string };
  changelog?: { id?: string | number; items?: ChangelogItem[] };
}

export async function issueTrigger(event: JiraIssueEvent): Promise<void> {
  const issueId = event.issue?.id;
  if (!issueId) return;
  const labels = event.issue?.fields?.labels;
  const projectKey = event.issue?.fields?.project?.key;
  const demo = await isDemoIssueDuringRun(demoGuardDeps(), {
    issueId,
    ...(event.issue?.key ? { issueKey: event.issue.key } : {}),
    ...(typeof projectKey === 'string' ? { projectKey } : {}),
    ...(Array.isArray(labels)
      ? { labels: labels.filter((l): l is string => typeof l === 'string') }
      : {}),
  }).catch(() => false); // never let the check stop normal recording
  if (demo) {
    console.log(`ChangeGuard: ${event.issue?.key ?? issueId} skipped (demo data run)`);
    return;
  }
  try {
    await recordRequirementChange(productionDeps('app'), {
      issueId,
      ...((event.atlassianId ?? event.user?.accountId)
        ? { actor: (event.atlassianId ?? event.user?.accountId)! }
        : {}),
      ...(event.changelog
        ? {
            changelog: {
              ...(event.changelog.id !== undefined ? { id: String(event.changelog.id) } : {}),
              ...(event.changelog.items ? { items: event.changelog.items } : {}),
            },
          }
        : {}),
    });
  } catch (err) {
    console.error(`ChangeGuard: could not record ${event.issue?.key ?? issueId}`, err);
    throw err;
  }
}
