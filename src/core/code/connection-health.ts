/**
 * Code connection health (FR-42, T-1301): per repository, when webhooks last arrived and how
 * many of its recent commits named a tracked issue. The webhook records it; the project page
 * summarises it. Pure: time comes in as a parameter.
 */
import { shaMatch } from './sha';

export const MAX_RECENT_COMMITS = 50;
/** A repository counts as connected while it delivered within this many days. */
export const ACTIVE_DAYS = 7;
/** PRD success metric: at least 90% of recent commits linked to an issue. */
export const LINK_TARGET = 0.9;

export interface RecentCommit {
  sha: string;
  at: string;
  linked: boolean;
}

export interface RepoActivity {
  repo: string;
  host: 'github' | 'bitbucket';
  firstSeenAt: string;
  lastDeliveryAt: string;
  deliveries: number;
  /** Newest last, at most MAX_RECENT_COMMITS. */
  recent: RecentCommit[];
}

export function noteDelivery(
  prev: RepoActivity | undefined,
  input: {
    repo: string;
    host: RepoActivity['host'];
    at: string;
    commits: readonly RecentCommit[];
  },
): RepoActivity {
  const recent = [...(prev?.recent ?? [])];
  for (const c of input.commits) {
    const i = recent.findIndex((r) => shaMatch(r.sha, c.sha));
    if (i < 0) recent.push({ ...c });
    else if (c.linked && !recent[i]!.linked) recent[i] = { ...recent[i]!, linked: true };
  }
  return {
    repo: input.repo,
    host: input.host,
    firstSeenAt: prev?.firstSeenAt ?? input.at,
    lastDeliveryAt: input.at,
    deliveries: (prev?.deliveries ?? 0) + 1,
    recent: recent.slice(-MAX_RECENT_COMMITS),
  };
}

export const markLinked = (r: RepoActivity, sha: string): RepoActivity => ({
  ...r,
  recent: r.recent.map((c) => (shaMatch(c.sha, sha) ? { ...c, linked: true } : c)),
});

export interface RepoHealth {
  repo: string;
  host: RepoActivity['host'];
  lastDeliveryAt: string;
  deliveries: number;
  /** Delivered within ACTIVE_DAYS. */
  active: boolean;
  commits: number;
  linked: number;
  /** 0..1; missing when no commits were seen. */
  share?: number;
}

export interface HealthSummary {
  /** Some repository delivered within ACTIVE_DAYS. */
  connected: boolean;
  repos: RepoHealth[];
  commits: number;
  linked: number;
  share?: number;
  meetsTarget: boolean;
}

export function healthSummary(repos: readonly RepoActivity[], now: string): HealthSummary {
  const nowMs = Date.parse(now);
  const rows = [...repos]
    .sort((a, b) => b.lastDeliveryAt.localeCompare(a.lastDeliveryAt))
    .map((r): RepoHealth => {
      const linked = r.recent.filter((c) => c.linked).length;
      const age = nowMs - Date.parse(r.lastDeliveryAt);
      return {
        repo: r.repo,
        host: r.host,
        lastDeliveryAt: r.lastDeliveryAt,
        deliveries: r.deliveries,
        active: !Number.isNaN(age) && age <= ACTIVE_DAYS * 86_400_000,
        commits: r.recent.length,
        linked,
        ...(r.recent.length ? { share: linked / r.recent.length } : {}),
      };
    });
  const commits = rows.reduce((n, r) => n + r.commits, 0);
  const linked = rows.reduce((n, r) => n + r.linked, 0);
  const share = commits ? linked / commits : undefined;
  return {
    connected: rows.some((r) => r.active),
    repos: rows,
    commits,
    linked,
    ...(share !== undefined ? { share } : {}),
    meetsTarget: share !== undefined && share >= LINK_TARGET,
  };
}
