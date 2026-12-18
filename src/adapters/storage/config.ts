/** Site and project settings in storage: `config:global` and `config:{projectKey}` (defaults when missing). */
import type { ProjectConfig, ReleaseGateConfig } from '../../core/types';
import { DEFAULT_PROJECT_CONFIG } from '../../shared/config/defaults';
import type { KeyValueStore } from './kv';

export interface GlobalConfig {
  /** Custom field id of the acceptance criteria field, found by name on first run (T-1601). */
  acFieldId?: string;
  /** Project keys ChangeGuard has tracked; webhooks link only these keys (so "UTF-8" never matches). */
  projectKeys?: string[];
  /** When first-run detection last ran. */
  detectedAt?: string;
}

/** Internal stored gate metadata. Older project settings contain only the target status name. */
export type StoredProjectConfig = ProjectConfig & {
  releaseGate: ReleaseGateConfig & { targetStatusIds?: string[] };
};

export interface ConfigStore {
  getGlobal(): Promise<GlobalConfig | undefined>;
  setGlobal(value: GlobalConfig): Promise<void>;
  getProject(projectKey: string): Promise<StoredProjectConfig>;
  setProject(projectKey: string, value: StoredProjectConfig): Promise<void>;
}

export function createConfigStore(kv: KeyValueStore): ConfigStore {
  return {
    getGlobal: () => kv.get<GlobalConfig>('config:global'),
    setGlobal: (value) => kv.set('config:global', value),
    async getProject(projectKey) {
      const saved = await kv.get<Partial<StoredProjectConfig>>(`config:${projectKey}`);
      return {
        ...DEFAULT_PROJECT_CONFIG,
        ...saved,
        ruleWeights: { ...DEFAULT_PROJECT_CONFIG.ruleWeights, ...saved?.ruleWeights },
      };
    },
    setProject: (projectKey, value) => kv.set(`config:${projectKey}`, value),
  };
}
