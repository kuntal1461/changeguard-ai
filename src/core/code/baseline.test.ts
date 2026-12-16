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
