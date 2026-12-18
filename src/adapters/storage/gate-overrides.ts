/**
 * Release gate overrides (T-1104, FR-25) under `gateoverride:{projectKey}:{issueId}`. A project
 * admin records one, with a reason, for the issue's current story version, stale sign-offs and
 * retained material commits at the time; the validator lets the transition through while that holds.
 */
import type { AccountId, IsoTime } from '../../core/types';
import type { KeyValueStore } from './kv';

export interface GateOverride {
  by: AccountId;
  at: IsoTime;
  reason: string;
  /** Story version the override was given on. */
  version: number;
  /** Ids of the stale sign-offs it covers. */
  signOffIds: string[];
  /** Material commits known when the override was given. Optional for existing records. */
  materialShas?: string[];
}

export const gateOverrideKey = (projectKey: string, issueId: string) =>
  `gateoverride:${projectKey}:${issueId}`;

export interface GateOverrideStore {
  load(projectKey: string, issueId: string): Promise<GateOverride | undefined>;
  save(projectKey: string, issueId: string, value: GateOverride): Promise<void>;
}

export function createGateOverrideStore(kv: KeyValueStore): GateOverrideStore {
  return {
    load: (projectKey, issueId) => kv.get<GateOverride>(gateOverrideKey(projectKey, issueId)),
    save: (projectKey, issueId, value) => kv.set(gateOverrideKey(projectKey, issueId), value),
  };
}
