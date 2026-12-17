/**
 * Design docs tracked per issue (T-1201), key `design:{issueId}`: linked Confluence pages and
 * repo design files with their versions. Capped at 10 docs × 20 versions by core/design.
 */
import { MAX_DESIGN_DOCS, MAX_DOC_VERSIONS, type DesignDoc } from '../../core/design/design-docs';
import type { KeyValueStore } from './kv';

const keyFor = (issueId: string) => `design:${issueId}`;

export interface DesignStore {
  load(issueId: string): Promise<DesignDoc[]>;
  save(issueId: string, docs: readonly DesignDoc[]): Promise<void>;
}

export function createDesignStore(kv: KeyValueStore): DesignStore {
  return {
    async load(issueId) {
      return (await kv.get<DesignDoc[]>(keyFor(issueId))) ?? [];
    },
    async save(issueId, docs) {
      await kv.set(
        keyFor(issueId),
        docs
          .slice(0, MAX_DESIGN_DOCS)
          .map((d) => ({ ...d, versions: d.versions.slice(-MAX_DOC_VERSIONS) })),
      );
    },
  };
}
