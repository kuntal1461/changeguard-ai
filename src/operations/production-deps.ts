/** Real dependencies for Forge functions. `app` only in triggers, webhooks and the validator. */
import { randomUUID } from 'node:crypto';
import { jiraAs, type Who } from '../adapters/jira/client';
import { createJiraComments } from '../adapters/jira/comments';
import { createJiraIssues } from '../adapters/jira/issues';
import { createIssueVisibility } from '../adapters/jira/visibility';
import { createConfigStore } from '../adapters/storage/config';
import { forgeKvs } from '../adapters/storage/kv';
import { createNotificationLog } from '../adapters/storage/notifications';
import { createRecordStore } from '../adapters/storage/records';
import type { TrackingDeps } from './deps';
import type { ChangeImpactDeps } from './get-change-impact';
import type { NotifyDeps } from './notify-approvers';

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

/** Panel "Notify QA": the comment is written as the viewing user. */
export function notifyDeps(): NotifyDeps {
  return {
    ...productionDeps('user'),
    comments: createJiraComments(jiraAs('user')),
    notifications: createNotificationLog(forgeKvs),
  };
}
