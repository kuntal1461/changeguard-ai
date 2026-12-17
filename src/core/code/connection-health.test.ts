import { describe, expect, it } from 'vitest';
import {
  healthSummary,
  markLinked,
  MAX_RECENT_COMMITS,
  noteDelivery,
  type RepoActivity,
} from './connection-health';

const NOW = '2026-12-17T12:00:00Z';

describe('noteDelivery', () => {
  it('starts a repository and counts the delivery and its commits', () => {
    const r = noteDelivery(undefined, {
      repo: 'w/payment-service',
      host: 'bitbucket',
      at: NOW,
      commits: [
        { sha: 'a'.repeat(40), at: NOW, linked: true },
        { sha: 'b'.repeat(40), at: NOW, linked: false },
      ],
    });
    expect(r).toMatchObject({
      repo: 'w/payment-service',
      host: 'bitbucket',
      firstSeenAt: NOW,
      lastDeliveryAt: NOW,
      deliveries: 1,
    });
    expect(r.recent).toHaveLength(2);
  });

  it('counts a commit once (a short id matches its full id) and keeps it linked once linked', () => {
    let r = noteDelivery(undefined, {
      repo: 'w/r',
      host: 'github',
      at: NOW,
      commits: [{ sha: 'a'.repeat(40), at: NOW, linked: false }],
    });
    r = noteDelivery(r, {
      repo: 'w/r',
      host: 'github',
      at: NOW,
      commits: [{ sha: 'a'.repeat(12), at: NOW, linked: true }],
    });
    expect(r.recent).toEqual([{ sha: 'a'.repeat(40), at: NOW, linked: true }]);
    expect(r.deliveries).toBe(2);
  });

  it('keeps only the most recent commits', () => {
    const commits = Array.from({ length: MAX_RECENT_COMMITS + 10 }, (_, i) => ({
      sha: i.toString(16).padStart(40, '0'),
      at: NOW,
      linked: false,
    }));
    const r = noteDelivery(undefined, { repo: 'w/r', host: 'github', at: NOW, commits });
    expect(r.recent).toHaveLength(MAX_RECENT_COMMITS);
  });
});

describe('markLinked', () => {
  it('marks a confirmed commit as linked', () => {
    const r: RepoActivity = {
      repo: 'w/r',
      host: 'github',
      firstSeenAt: NOW,
      lastDeliveryAt: NOW,
      deliveries: 1,
      recent: [{ sha: 'a'.repeat(40), at: NOW, linked: false }],
    };
    expect(markLinked(r, 'a'.repeat(7)).recent[0]!.linked).toBe(true);
  });
});

describe('healthSummary', () => {
  const repo = (name: string, last: string, linked: number, unlinked: number): RepoActivity => ({
    repo: name,
    host: 'bitbucket',
    firstSeenAt: last,
    lastDeliveryAt: last,
    deliveries: 3,
    recent: [
      ...Array.from({ length: linked }, (_, i) => ({ sha: `l${i}`, at: last, linked: true })),
      ...Array.from({ length: unlinked }, (_, i) => ({ sha: `u${i}`, at: last, linked: false })),
    ],
  });

  it('is not connected without deliveries', () => {
    expect(healthSummary([], NOW)).toEqual({
      connected: false,
      repos: [],
      commits: 0,
      linked: 0,
      meetsTarget: false,
    });
  });

  it('lists repositories newest first, with the share of recent commits linked to issues', () => {
    const s = healthSummary(
      [repo('w/old', '2026-12-01T00:00:00Z', 1, 1), repo('w/new', '2026-12-17T11:00:00Z', 9, 1)],
      NOW,
    );
    expect(s.connected).toBe(true);
    expect(s.repos.map((r) => [r.repo, r.active, r.share])).toEqual([
      ['w/new', true, 0.9],
      ['w/old', false, 0.5],
    ]);
    expect(s).toMatchObject({ commits: 12, linked: 10, meetsTarget: false });
    expect(s.share).toBeCloseTo(10 / 12);
  });

  it('meets the 90% target when nine in ten recent commits are linked', () => {
    expect(healthSummary([repo('w/r', NOW, 9, 1)], NOW).meetsTarget).toBe(true);
  });

  it('is connected only while some repository delivered in the last week', () => {
    expect(healthSummary([repo('w/old', '2026-12-01T00:00:00Z', 1, 0)], NOW).connected).toBe(false);
  });
});
