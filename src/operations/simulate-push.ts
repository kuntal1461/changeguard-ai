/**
 * "Simulate a push" (T-1602): lets a project admin see code drift without setting up a repository
 * webhook. It builds a sample push (the demo rounding story's key in the message, files under
 * src/payment/) and feeds it through recordCodeDelivery, the same operation the code webhook
 * uses; nothing is sent over HTTP. Simulated pushes are marked: repository `demo/payment-service`,
 * "[simulated]" in the message, and delivery ids starting with `changeguard-demo:`.
 * Runs as the user (the admin check and issue reads are theirs).
 */
import type { Delivery } from '../adapters/code-hosts/webhook-payloads';
import type { ProjectPermissionsPort } from '../adapters/jira/permissions';
import type { DemoStateStore } from '../adapters/storage/demo-state';
import { sha256Hex } from '../core/util/sha256';
import { DEMO_REPO, ROUNDING_STORY } from '../shared/config/demo-content';
import { recordCodeDelivery, type CodeDeps, type CodeOutcome } from './record-code-event';
import { ensureSetup, rememberProject } from './setup';

export interface SimulatePushDeps extends CodeDeps {
  /** Must act as the viewing user (asUser). */
  permissions: Pick<ProjectPermissionsPort, 'canAdministerProject'>;
  demoState: DemoStateStore;
}

export const SIMULATED_MARK = '[simulated]';
export const DEMO_DELIVERY_PREFIX = 'changeguard-demo:';
/** The last demo step: simulated pushes need the demo data in place. */
export const DEMO_READY_STEP = 'signoff:rounding-qa';

export type SimulatePushResult =
  | { ok: true; issueKey: string; message: string; status: CodeOutcome['status'] }
  | { ok: false; reason: 'forbidden' | 'no-demo-data' };

/**
 * Simulated push number `n` for `issueKey` (0 = the code QA tested, 1+ = later changes). Commit
 * ids are stable per project, issue, push and commit, so a repeated delivery adds nothing. Pure.
 */
export function demoPush(
  projectKey: string,
  issueKey: string,
  n: number,
  commits: ReadonlyArray<{ message: string; files: readonly string[] }>,
  at: string,
): Delivery {
  return {
    kind: 'push',
    host: 'bitbucket',
    deliveryId: `${DEMO_DELIVERY_PREFIX}${projectKey}:${issueKey}:${n}`,
    repo: DEMO_REPO,
    changes: [
      {
        branch: `${issueKey}-${ROUNDING_STORY.branchSuffix}`,
        createdBranch: false,
        truncated: false,
        commits: commits.map((c, i) => ({
          sha: sha256Hex(`${DEMO_DELIVERY_PREFIX}${projectKey}:${issueKey}:${n}:${i}`).slice(0, 40),
          at,
          message: `${issueKey} ${c.message} ${SIMULATED_MARK}`,
          author: 'ChangeGuard demo',
          files: [...c.files],
        })),
      },
    ],
  };
}

/** The message of simulated push `n` (1 = worked example B's "Refactor limit rounding"). */
export const driftMessage = (n: number): string =>
  n <= 1 ? ROUNDING_STORY.driftCommit.message : `${ROUNDING_STORY.driftCommit.message} (${n})`;

export async function simulatePush(
  deps: SimulatePushDeps,
  input: { projectKey: string },
): Promise<SimulatePushResult> {
  if (!(await deps.permissions.canAdministerProject(input.projectKey)))
    return { ok: false, reason: 'forbidden' };
  const state = await deps.demoState.load(input.projectKey);
  const story = state?.issues.rounding;
  if (!state || !story || !state.done.includes(DEMO_READY_STEP))
    return { ok: false, reason: 'no-demo-data' };

  // Code deliveries only link issues of tracked projects; the demo project is one.
  await rememberProject(deps, await ensureSetup(deps), input.projectKey);
  const n = state.pushes + 1;
  const commit = { message: driftMessage(n), files: ROUNDING_STORY.driftCommit.files };
  const delivery = demoPush(input.projectKey, story.key, n, [commit], deps.now());
  const outcome = await recordCodeDelivery(deps, delivery);
  const latest = (await deps.demoState.load(input.projectKey)) ?? state;
  await deps.demoState.save(input.projectKey, { ...latest, pushes: Math.max(latest.pushes, n) });
  return {
    ok: true,
    issueKey: story.key,
    message: `${story.key} ${commit.message} ${SIMULATED_MARK}`,
    status: outcome.status,
  };
}
