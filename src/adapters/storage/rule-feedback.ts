/**
 * "Not relevant here" feedback per project (key `feedback:{projectKey}`, T-0603, FR-29): who
 * lowered which rule's weight, from what to what, on which issue, and whether it was undone.
 * Keeps the last 50 entries. The weights themselves live in `config:{projectKey}`.
 */
import type { AccountId, IsoTime } from '../../core/types';
import type { KeyValueStore } from './kv';

const KEEP = 50;
const keyFor = (projectKey: string) => `feedback:${projectKey}`;

export interface RuleFeedback {
  id: string;
  rule: string;
  from: number;
  to: number;
  by: AccountId;
  at: IsoTime;
  issueId: string;
  issueKey: string;
  undone?: { by: AccountId; at: IsoTime };
}

export interface RuleFeedbackLog {
  list(projectKey: string): Promise<RuleFeedback[]>;
  add(projectKey: string, entry: RuleFeedback): Promise<void>;
  markUndone(projectKey: string, id: string, undone: RuleFeedback['undone']): Promise<void>;
}

export function createRuleFeedbackLog(kv: KeyValueStore): RuleFeedbackLog {
  const list = async (projectKey: string) =>
    (await kv.get<RuleFeedback[]>(keyFor(projectKey))) ?? [];
  return {
    list,
    async add(projectKey, entry) {
      await kv.set(keyFor(projectKey), [...(await list(projectKey)), entry].slice(-KEEP));
    },
    async markUndone(projectKey, id, undone) {
      const all = await list(projectKey);
      await kv.set(
        keyFor(projectKey),
        all.map((e) => (e.id === id && undone ? { ...e, undone } : e)),
      );
    },
  };
}
