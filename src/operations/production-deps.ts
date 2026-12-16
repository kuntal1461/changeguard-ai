/** Real dependencies for Forge functions. `app` only in triggers, webhooks and the validator. */
import { randomUUID } from 'node:crypto';
import { jiraAs, type Who } from '../adapters/jira/client';
import { createJiraIssues } from '../adapters/jira/issues';
import { createConfigStore } from '../adapters/storage/config';
import { forgeKvs } from '../adapters/storage/kv';
import { createRecordStore } from '../adapters/storage/records';
import type { TrackingDeps } from './deps';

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
