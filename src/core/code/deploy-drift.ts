/**
 * Deployment drift, rule R17 (FR-41, T-1206): commits that landed after the newest QA sign-off
 * (or its later "not material" dismissal), are not in the approved code, and are contained in a
 * successful deployment. When the graph gives a deployment's commit list it is used; otherwise
 * a deployment is taken to contain the linked commits made before it finished. Pure.
 */
import type { CodeEvent, Evidence } from '../types';
import { coveredSince } from '../evidence/lifecycle';
import { inBaseline } from './baseline';
import { shaMatch } from './sha';

/** One deployment, as stored after the graph cross-check (no names: storage is shared). */
export interface DeploymentFact {
  /** Provider state, e.g. SUCCESSFUL; anything else is ignored. */
  state?: string;
  /** When it finished (last updated). */
  at?: string;
  /** Commit ids it contains, when the graph says. */
  commits?: readonly string[];
}

const SHORT = 7;

export function deploymentDrift(
  evidence: readonly Evidence[],
  events: readonly CodeEvent[],
  deployments: readonly DeploymentFact[],
): { shas: string[]; inferred?: true } | undefined {
  const qa = evidence
    .filter((e) => e.kind === 'qa' && e.state !== 'superseded')
    .sort((a, b) => Date.parse(coveredSince(b)) - Date.parse(coveredSince(a)))[0];
  if (!qa) return undefined;
  const done = deployments.filter(
    (d) => d.state?.toUpperCase() === 'SUCCESSFUL' && !Number.isNaN(Date.parse(d.at ?? '')),
  );
  if (done.length === 0) return undefined;

  const since = Date.parse(coveredSince(qa));
  const shas: string[] = [];
  let inferred = false;
  const sorted = [...events].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  for (const e of sorted) {
    const at = Date.parse(e.at);
    if (at <= since || inBaseline(qa.codeBaseline, e.sha)) continue;
    const confirmed = done.some((d) => d.commits?.some((c) => shaMatch(c, e.sha)));
    const possible = done.some((d) => d.commits === undefined && Date.parse(d.at!) >= at);
    const deployed = confirmed || possible;
    const short = e.sha.slice(0, SHORT);
    if (deployed && !shas.includes(short)) {
      shas.push(short);
      inferred ||= !confirmed;
    }
  }
  return shas.length ? { shas, ...(inferred ? { inferred: true as const } : {}) } : undefined;
}
