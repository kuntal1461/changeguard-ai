import { describe, expect, it } from 'vitest';
import { missedCommits } from './graph-commits';
import type { CodeEvent } from '../types';

const paths = { minorPaths: ['**/*.md'], highRiskPaths: ['src/payment/**'] };
const known: CodeEvent = {
  at: '2026-12-15T09:20:00Z',
  type: 'push',
  sha: '7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b',
  class: 'material',
  highRisk: false,
};

describe('missedCommits', () => {
  it('adds commits the webhooks missed as material events with unknown files', () => {
    const added = missedCommits(
      [known],
      [{ sha: 'abcdef1234567890', at: '2026-12-16T10:00:00+05:30', message: 'PAY-118 fix\nbody' }],
      paths,
    );
    expect(added).toEqual([
      {
        at: '2026-12-16T04:30:00.000Z',
        type: 'push',
        sha: 'abcdef1234567890',
        message: 'PAY-118 fix',
        class: 'material',
        highRisk: false,
      },
    ]);
  });

  it('skips commits already known (prefix match), without a time, or repeated', () => {
    const added = missedCommits(
      [known],
      [
        { sha: '7a8b9c0d1e2f', at: '2026-12-15T09:20:00Z' },
        { sha: 'feedfacecafe', at: 'not a date' },
        { sha: 'beefbeef1234', at: '2026-12-16T00:00:00Z' },
        { sha: 'BEEFBEEF1234', at: '2026-12-16T00:00:00Z' },
        { sha: '', at: '2026-12-16T00:00:00Z' },
      ],
      paths,
    );
    expect(added.map((e) => e.sha)).toEqual(['beefbeef1234']);
  });

  it('is idempotent: a second pass over the merged events adds nothing', () => {
    const commits = [{ sha: 'beefbeef1234', at: '2026-12-16T00:00:00Z' }];
    const first = missedCommits([known], commits, paths);
    expect(missedCommits([known, ...first], commits, paths)).toEqual([]);
  });
});
