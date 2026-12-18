/**
 * Teamwork Graph cross-check state per issue (key `graph:{issueId}`, T-0408/T-1206): when the
 * graph was last asked (so opening the panel repeatedly does not re-query) and the newest
 * deployments it reported, without names or links (storage is shared by every viewer; R17 only
 * needs state, time and commits). Capped at 10 deployments.
 */
import type { DeploymentFact } from '../../core/code/deploy-drift';
import type { KeyValueStore } from './kv';

export const MAX_DEPLOYMENTS = 10;
const keyFor = (issueId: string) => `graph:${issueId}`;

export interface GraphCheck {
  checkedAt: string;
  deployments: DeploymentFact[];
}

export interface GraphCheckStore {
  get(issueId: string): Promise<GraphCheck | undefined>;
  set(issueId: string, check: GraphCheck): Promise<void>;
}

/** Newest first, capped. */
export function capDeployments(list: readonly DeploymentFact[]): DeploymentFact[] {
  return [...list]
    .sort((a, b) => Date.parse(b.at ?? '') - Date.parse(a.at ?? ''))
    .slice(0, MAX_DEPLOYMENTS);
}

export function createGraphCheckStore(kv: KeyValueStore): GraphCheckStore {
  return {
    get: (issueId) => kv.get<GraphCheck>(keyFor(issueId)),
    async set(issueId, check) {
      await kv.set(keyFor(issueId), { ...check, deployments: capDeployments(check.deployments) });
    },
  };
}
