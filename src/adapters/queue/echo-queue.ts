/**
 * The echo search queue (Forge async events, `@forge/events`): the issue trigger pushes one job
 * per version with removed values; the `echo-consumer` module runs features/tracking/echo-worker.ts
 * with its own time limit, so the trigger stays short (architecture.md "Step 5").
 */
import { Queue } from '@forge/events';

export const ECHO_QUEUE_KEY = 'echo-scan';

/** One echo search job: the version the values came from, and the signature to mark done. */
export interface EchoJob extends Record<string, unknown> {
  issueId: string;
  projectKey: string;
  version: number;
  signature: string;
}

export interface EchoQueuePort {
  push(job: EchoJob): Promise<void>;
}

export function createEchoQueue(): EchoQueuePort {
  const queue = new Queue({ key: ECHO_QUEUE_KEY });
  return {
    async push(job) {
      await queue.push({ body: job });
    },
  };
}

/** In-memory queue for tests: jobs are kept in order and run by the test. */
export class FakeEchoQueue implements EchoQueuePort {
  readonly jobs: EchoJob[] = [];
  async push(job: EchoJob): Promise<void> {
    this.jobs.push(structuredClone(job));
  }
}
