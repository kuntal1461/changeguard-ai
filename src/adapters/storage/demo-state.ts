/**
 * In-app demo data progress per project (key `demo:{projectKey}`, T-1602): which steps already
 * ran and the issues they created, so "Use demo data" never creates anything twice and a run
 * cut short (resolver time limit) carries on where it stopped. Also counts simulated pushes.
 */
import type { AccountId, IsoTime } from '../../core/types';
import type { KeyValueStore } from './kv';

export type DemoIssueRole =
  | 'limit'
  | 'limit-test-1'
  | 'limit-test-2'
  | 'limit-test-3'
  | 'email'
  | 'rounding'
  | 'rounding-test-1'
  | 'rounding-test-2';

export interface DemoChoices {
  storyType: string;
  testType: string;
  linkType: string;
  /** True when ChangeGuard will count the linked tests as tests (type or link names "test"). */
  testsRecognised: boolean;
}

/** A sign-off the demo gave, so its last step can put it back if a concurrent save lost it. */
export interface DemoSignOff {
  role: DemoIssueRole;
  kind: 'qa' | 'dev-start';
  version: number;
  at: IsoTime;
}

export interface DemoState {
  by: AccountId;
  startedAt: IsoTime;
  /** Step ids that finished. */
  done: string[];
  issues: Partial<Record<DemoIssueRole, { id: string; key: string }>>;
  choices?: DemoChoices;
  /** The acceptance criteria went into the description (the site's AC field refused them). */
  acInDescription?: boolean;
  /** A run is going on until this time (a second click meanwhile does nothing). */
  runningUntil?: IsoTime;
  completedAt?: IsoTime;
  /** Simulated pushes made so far. */
  pushes: number;
  /** Sign-offs the demo gave (checked again by its last step). */
  signOffs?: DemoSignOff[];
  /** The limit story version that got the change reason. */
  reasonVersion?: number;
}

export interface DemoStateStore {
  load(projectKey: string): Promise<DemoState | undefined>;
  save(projectKey: string, state: DemoState): Promise<void>;
}

const keyFor = (projectKey: string) => `demo:${projectKey}`;

export function createDemoStateStore(kv: KeyValueStore): DemoStateStore {
  return {
    load: (projectKey) => kv.get<DemoState>(keyFor(projectKey)),
    save: (projectKey, state) => kv.set(keyFor(projectKey), state),
  };
}
