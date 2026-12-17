/**
 * Echo worker (T-0703): the `echo-consumer` queue consumer. The issue trigger queues one job per
 * requirement version with removed values; this searches as the app and stores the echoes
 * (operations/scan-echoes.ts). Failures are logged, not retried: the next edit queues again.
 */
import { scanEchoes } from '../../operations/scan-echoes';
import { echoScanDeps } from '../../operations/production-deps';
import type { EchoJob } from '../../adapters/queue/echo-queue';

export interface EchoEvent {
  body?: Partial<EchoJob>;
}

/** Checks the queued body, so a malformed event is dropped rather than retried. Exported for tests. */
export function toEchoJob(body: Partial<EchoJob> | undefined): EchoJob | undefined {
  if (
    !body ||
    typeof body.issueId !== 'string' ||
    typeof body.projectKey !== 'string' ||
    typeof body.version !== 'number' ||
    typeof body.signature !== 'string'
  )
    return undefined;
  return {
    issueId: body.issueId,
    projectKey: body.projectKey,
    version: body.version,
    signature: body.signature,
  };
}

export async function echoWorker(event: EchoEvent): Promise<void> {
  const job = toEchoJob(event.body);
  if (!job) {
    console.warn('ChangeGuard: echo job without issue, project, version or signature; dropped');
    return;
  }
  try {
    const out = await scanEchoes(echoScanDeps(), job);
    if (out.status === 'skipped')
      console.log(
        `ChangeGuard: echo search for ${job.issueId} v${job.version} skipped (${out.reason})`,
      );
  } catch (err) {
    console.error(`ChangeGuard: echo search for ${job.issueId} v${job.version} failed`, err);
  }
}
