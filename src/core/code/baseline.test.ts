import { describe, expect, it } from 'vitest';
import { captureBaseline, inBaseline } from './baseline';
import type { CodeEvent, CodeState } from '../types';

const ev = (
  sha: string,
  at: string,
  branch?: string,
  type: CodeEvent['type'] = 'push',
): CodeEvent => ({
  at,
  type,
  sha,
  ...(branch ? { branch } : {}),
  class: 'material',
  highRisk: false,
});

const code: CodeState = {
  source: 'bitbucket',
  prs: [
    { id: 57, title: 'PAY-118 rounding', state: 'OPEN', headSha: 'd4e5f6' },
    { id: 12, title: 'old try', state: 'DECLINED', headSha: 'zzz' },
    { id: 41, title: 'PAY-102 limit', state: 'MERGED', headSha: 'a1b2c3' },
  ],
  events: [
    ev('c1', '2026-12-13T10:00:00Z', 'PAY-118-rounding'),
    ev('d4e5f6', '2026-12-14T10:00:00Z', 'PAY-118-rounding'),
    ev('b1', '2026-12-14T09:00:00Z', 'PAY-118-docs'),
    ev('m1', '2026-12-14T12:00:00Z', undefined, 'pr-merged'),
  ],
};

describe('captureBaseline', () => {
  it('holds linked PRs (not declined) with head SHAs, sorted by id', () => {
    expect(captureBaseline(code).prs).toEqual([
      { id: 41, headSha: 'a1b2c3' },
      { id: 57, headSha: 'd4e5f6' },
    ]);
  });

  it('holds the newest linked commit per branch', () => {
    expect(captureBaseline(code).shas).toEqual(['b1', 'd4e5f6']);
  });

  it('is empty when there is no code yet', () => {
    expect(captureBaseline({ source: 'bitbucket', prs: [], events: [] })).toEqual({
      shas: [],
      prs: [],
    });
  });

  it('can be stored on an evidence record', () => {
    const evidence = {
      id: 'e1',
      kind: 'qa' as const,
      by: 'qa',
      at: '2026-12-14T11:00:00Z',
      version: 1,
      codeBaseline: captureBaseline(code),
      source: 'status:QA Approved',
      state: 'valid' as const,
    };
    expect(JSON.parse(JSON.stringify(evidence)).codeBaseline).toEqual(captureBaseline(code));
  });
});

describe('inBaseline', () => {
  const baseline = captureBaseline(code);
  it('knows branch heads and PR heads', () => {
    expect(inBaseline(baseline, 'b1')).toBe(true);
    expect(inBaseline(baseline, 'a1b2c3')).toBe(true);
    expect(inBaseline(baseline, '7a8b9c')).toBe(false);
  });
  it('matches a full id against a short PR head (Bitbucket)', () => {
    const b = { shas: [], prs: [{ id: 57, headSha: 'd4e5f6a7b8c9' }] };
    expect(inBaseline(b, 'd4e5f6a7b8c9d0e1f2a3b4c5d6e7f8091a2b3c4d')).toBe(true);
  });
});

describe('captureBaseline as of a time (L5: late sign-offs)', () => {
  const late: CodeState = {
    source: 'bitbucket',
    prs: [
      { id: 57, title: 'PAY-118 rounding', state: 'OPEN', headSha: 'p3' },
      { id: 58, title: 'PAY-118 later', state: 'OPEN', headSha: 'q1' },
      { id: 41, title: 'PAY-102 limit', state: 'MERGED', headSha: 'a1b2c3' },
      { id: 60, title: 'PAY-118 moved', state: 'OPEN', headSha: 'r2' },
    ],
    events: [
      ev('p1', '2026-12-14T09:00:00Z', 'PAY-118-rounding'),
      { ...ev('p1', '2026-12-14T09:01:00Z', 'PAY-118-rounding', 'pr-opened'), prId: 57 },
      ev('p2', '2026-12-14T10:00:00Z', 'PAY-118-rounding'),
      { ...ev('p2', '2026-12-14T10:01:00Z', 'PAY-118-rounding', 'pr-updated'), prId: 57 },
      // after the sign-off at 11:00
      ev('p3', '2026-12-14T12:00:00Z', 'PAY-118-rounding'),
      { ...ev('p3', '2026-12-14T12:01:00Z', 'PAY-118-rounding', 'pr-updated'), prId: 57 },
      { ...ev('q1', '2026-12-14T12:30:00Z', 'PAY-118-later', 'pr-opened'), prId: 58 },
      { ...ev('r2', '2026-12-14T12:40:00Z', 'PAY-118-moved', 'pr-updated'), prId: 60 },
    ],
  };
  const signedAt = '2026-12-14T11:00:00Z';

  it('takes the newest commit per branch at or before the time', () => {
    expect(captureBaseline(late, signedAt).shas).toEqual(['p2']);
  });

  it('takes each PR head as it was then, and leaves out PRs opened or moved later', () => {
    expect(captureBaseline(late, signedAt).prs).toEqual([
      { id: 41, headSha: 'a1b2c3' },
      { id: 57, headSha: 'p2' },
    ]);
  });

  it('so a push between the sign-off and a late trigger is not counted as covered', () => {
    const b = captureBaseline(late, signedAt);
    expect(inBaseline(b, 'p3')).toBe(false);
    expect(inBaseline(b, 'p2')).toBe(true);
  });

  it('without a time, is the state now', () => {
    expect(captureBaseline(late).prs.map((p) => p.headSha)).toEqual(['a1b2c3', 'p3', 'q1', 'r2']);
  });
});

describe('captureBaseline as of a time, when code arrived after it (late pushes)', () => {
  const pushedLate: CodeState = {
    source: 'github',
    prs: [],
    events: [
      ev('old', '2026-12-10T10:00:00Z', 'PAY-1-x'),
      // authored an hour before the sign-off, but the push may have arrived after it
      ev('recent', '2026-12-14T09:00:00Z', 'PAY-1-x'),
    ],
    lastSyncedAt: '2026-12-14T10:05:00Z',
  };
  const signOff = '2026-12-14T10:00:00Z';
  const day = 24 * 60 * 60 * 1000;

  it('counts commits authored shortly before the sign-off as after it when code synced later', () => {
    expect(captureBaseline(pushedLate, signOff, day).shas).toEqual(['old']);
  });

  it('keeps them when the last sync was before the sign-off', () => {
    const synced = { ...pushedLate, lastSyncedAt: '2026-12-14T09:30:00Z' };
    expect(captureBaseline(synced, signOff, day).shas).toEqual(['recent']);
  });

  it('without a window, uses commit times only (as before)', () => {
    expect(captureBaseline(pushedLate, signOff).shas).toEqual(['recent']);
  });
});
