/**
 * Demo race guard (T-1602). "Use demo data" edits issues as the user, so the manifest's
 * `ignoreSelf` filter does not drop the issue events those edits cause. The issue trigger would
 * then record the same issue at the same time as the demo, and its save could overwrite the
 * demo's sign-offs. While a demo run holds its lock (`demo:{projectKey}.runningUntil`), the
 * trigger skips issues labelled `changeguard-demo`: the demo records them itself.
 *
 * Cheap: one storage read per event; Jira is read only while a demo is running in the project
 * and the event did not carry the labels.
 */
import type { JiraIssuesPort } from '../adapters/jira/issues';
import type { DemoStateStore } from '../adapters/storage/demo-state';
import type { IsoTime } from '../core/types';
import { DEMO_ISSUE_LABEL } from '../shared/config/demo-content';

export interface DemoGuardDeps {
  jira: Pick<JiraIssuesPort, 'getIssue'>;
  demoState: Pick<DemoStateStore, 'load'>;
  now(): IsoTime;
}

export interface DemoGuardEvent {
  issueId: string;
  issueKey?: string;
  projectKey?: string;
  /** The issue's labels when the event carried them. */
  labels?: readonly string[];
}

export async function isDemoIssueDuringRun(
  deps: DemoGuardDeps,
  event: DemoGuardEvent,
): Promise<boolean> {
  const projectKey = event.projectKey ?? event.issueKey?.split('-')[0];
  if (!projectKey) return false;
  const state = await deps.demoState.load(projectKey);
  const until = state?.runningUntil ? Date.parse(state.runningUntil) : Number.NaN;
  if (Number.isNaN(until) || until <= Date.parse(deps.now())) return false;
  if (Object.values(state!.issues).some((i) => i?.id === event.issueId)) return true;
  let labels: unknown = event.labels;
  if (!Array.isArray(labels)) {
    try {
      labels = (await deps.jira.getIssue(event.issueId)).tracked.labels;
    } catch {
      return false;
    }
  }
  return Array.isArray(labels) && labels.includes(DEMO_ISSUE_LABEL);
}
