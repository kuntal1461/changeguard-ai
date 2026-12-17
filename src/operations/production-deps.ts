/** Real dependencies for Forge functions. `app` only in triggers, webhooks and the validator. */
import { randomUUID } from 'node:crypto';
import { jiraAs, type Who } from '../adapters/jira/client';
import { createJiraIssues } from '../adapters/jira/issues';
import { createIssueVisibility } from '../adapters/jira/visibility';
import { createConfigStore } from '../adapters/storage/config';
import { forgeKvs } from '../adapters/storage/kv';
import { createRecordStore } from '../adapters/storage/records';
import type { TrackingDeps } from './deps';
import type { ChangeImpactDeps } from './get-change-impact';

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
