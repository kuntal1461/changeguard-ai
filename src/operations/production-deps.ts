/** Real dependencies for Forge functions. `app` only in triggers, webhooks and the validator. */
import { randomUUID } from 'node:crypto';
import { jiraAs, type Who } from '../adapters/jira/client';
import { createJiraComments } from '../adapters/jira/comments';
import { createJiraIssues } from '../adapters/jira/issues';
import { createProjectPermissions } from '../adapters/jira/permissions';
import { createJiraSearch } from '../adapters/jira/search';
import { createStatusNames } from '../adapters/jira/statuses';
import { createIssueVisibility } from '../adapters/jira/visibility';
import { createConfigStore } from '../adapters/storage/config';
import { createGateOverrideStore } from '../adapters/storage/gate-overrides';
import { forgeKvs } from '../adapters/storage/kv';
import { createNotificationLog } from '../adapters/storage/notifications';
import { createRecordStore } from '../adapters/storage/records';
import type { TrackingDeps } from './deps';
import type { ChangeImpactDeps } from './get-change-impact';
import type { SettingsDeps } from './update-project-settings';
import type { NotifyDeps } from './notify-approvers';
import type { ReleaseGateDeps } from './check-release-gate';
import type { ReadinessDeps } from './get-release-readiness';
import type { VersionExportDeps } from './get-version-export';
import type { OverrideDeps } from './override-release-gate';

export function productionDeps(who: Who): TrackingDeps {
  return {
    jira: createJiraIssues(jiraAs(who)),
    records: createRecordStore(forgeKvs),
    config: createConfigStore(forgeKvs),
    now: () => new Date().toISOString(),
    newId: () => randomUUID(),
    log: (message) => console.log(message),
  };
}

/** Panel reads: everything as the viewing user, including what they may see. */
export function panelDeps(): ChangeImpactDeps {
  return { ...productionDeps('user'), visibility: createIssueVisibility(jiraAs('user')) };
}

/** Settings page: the admin check and the field list run as the viewing user. */
export function settingsDeps(): SettingsDeps {
  const jira = jiraAs('user');
  return {
    config: createConfigStore(forgeKvs),
    permissions: createProjectPermissions(jira),
    jira: createJiraIssues(jira),
    log: (message) => console.log(message),
  };
}

/** Panel "Notify QA": the comment is written as the viewing user. */
export function notifyDeps(): NotifyDeps {
  return {
    ...productionDeps('user'),
    comments: createJiraComments(jiraAs('user')),
    notifications: createNotificationLog(forgeKvs),
  };
}

/** Project page: search, admin check and issue reads as the viewing user; records from storage. */
export function projectPageDeps(): ReadinessDeps & VersionExportDeps & OverrideDeps {
  const jira = jiraAs('user');
  return {
    search: createJiraSearch(jira),
    jira: createJiraIssues(jira),
    permissions: createProjectPermissions(jira),
    records: createRecordStore(forgeKvs),
    config: createConfigStore(forgeKvs),
    overrides: createGateOverrideStore(forgeKvs),
    now: () => new Date().toISOString(),
    log: (message) => console.log(message),
  };
}

/** Release gate validator: stored state, plus the target status name read as the app. */
export function releaseGateDeps(): ReleaseGateDeps {
  return {
    records: createRecordStore(forgeKvs),
    config: createConfigStore(forgeKvs),
    overrides: createGateOverrideStore(forgeKvs),
    statuses: createStatusNames(jiraAs('app')),
    log: (message) => console.log(message),
  };
}
