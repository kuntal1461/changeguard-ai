import { describe, expect, it } from 'vitest';
import {
  confidenceFor,
  decisionKey,
  scoreLink,
  suggestLinks,
  type LinkCandidate,
  type UnlinkedChange,
} from './link-inference';

const PAY_118: LinkCandidate = {
  key: 'PAY-118',
  summary: 'Round limit checks to two decimals',
  assigneeAccountId: 'acc-dev',
  inProgress: true,
  inProgressSince: '2026-12-14T09:00:00Z',
  files: ['src/payment/Rounding.java', 'src/payment/LimitValidator.java'],
};
const PAY_102: LinkCandidate = {
  key: 'PAY-102',
  summary: 'Lower the UPI transaction limit',
  inProgress: false,
  files: ['web/checkout/limit.ts'],
};

const commit = (over: Partial<UnlinkedChange> = {}): UnlinkedChange => ({
  sha: '7a8b9cd0e1f2a3b4c5d6e7f8091a2b3c4d5e6f70',
  at: '2026-12-15T09:20:00Z',
  message: 'Fix flaky build',
  branch: 'main',
  ...over,
});

describe('scoreLink: the five signals (FR-43)', () => {
  it('branch: the issue number after a slash or the key without its dash', () => {
    for (const branch of ['feature/118-rounding', 'pay118-rounding', 'bugfix/pay_118', '118-fix']) {
      expect(scoreLink(commit({ branch }), PAY_118, 'PAY').signals).toContain('branch');
    }
    for (const branch of ['main', 'feature/1180-x', 'release/2.4']) {
      expect(scoreLink(commit({ branch }), PAY_118, 'PAY').signals).not.toContain('branch');
    }
  });

  it('branch: two words of the summary in the branch name', () => {
    expect(
      scoreLink(commit({ branch: 'feature/round-limit-checks' }), PAY_118, 'PAY').signals,
    ).toContain('branch');
    expect(scoreLink(commit({ branch: 'feature/limit' }), PAY_118, 'PAY').signals).not.toContain(
      'branch',
    );
  });

  it('description: the PR description names the issue in any spelling', () => {
    for (const prDescription of ['Fixes pay-118', 'see PAY 118 for details', 'PAY_118']) {
      expect(scoreLink(commit({ prDescription }), PAY_118, 'PAY').signals).toContain('description');
    }
    expect(
      scoreLink(commit({ prDescription: 'Fixes PAY-1180' }), PAY_118, 'PAY').signals,
    ).not.toContain('description');
  });

  it('in progress: the author is the assignee and the commit came after work started', () => {
    expect(scoreLink(commit({ author: 'acc-dev' }), PAY_118, 'PAY').signals).toContain(
      'in-progress',
    );
    expect(
      scoreLink(commit({ author: 'acc-dev', at: '2026-12-13T09:00:00Z' }), PAY_118, 'PAY').signals,
    ).not.toContain('in-progress');
    expect(scoreLink(commit({ author: 'someone' }), PAY_118, 'PAY').signals).not.toContain(
      'in-progress',
    );
    expect(
      scoreLink(commit({ author: 'acc-dev' }), { ...PAY_118, inProgress: false }, 'PAY').signals,
    ).not.toContain('in-progress');
  });

  it('files: the commit touches a file an earlier PR or commit of the issue touched', () => {
    expect(
      scoreLink(commit({ files: ['src/payment/Rounding.java'] }), PAY_118, 'PAY').signals,
    ).toContain('files');
    expect(scoreLink(commit({ files: ['README.md'] }), PAY_118, 'PAY').signals).not.toContain(
      'files',
    );
    expect(scoreLink(commit(), PAY_118, 'PAY').signals).not.toContain('files');
  });

  it('message: the commit message resembles the summary', () => {
    expect(
      scoreLink(commit({ message: 'Round the limit checks properly' }), PAY_118, 'PAY').signals,
    ).toContain('message');
    expect(scoreLink(commit({ message: 'Bump version' }), PAY_118, 'PAY').signals).not.toContain(
      'message',
    );
  });

  it('adds the points of the signals that fired', () => {
    const s = scoreLink(
      commit({
        branch: 'feature/118-x',
        author: 'acc-dev',
        files: ['src/payment/Rounding.java'],
        message: 'Round limit checks',
      }),
      PAY_118,
      'PAY',
    );
    expect(s.signals).toEqual(['branch', 'in-progress', 'files', 'message']);
    expect(s.score).toBe(100);
    expect(s.confidence).toBe('high');
  });
});

describe('confidenceFor', () => {
  it('maps points to high, medium, low or nothing', () => {
    expect(confidenceFor(60)).toBe('high');
    expect(confidenceFor(35)).toBe('medium');
    expect(confidenceFor(20)).toBe('low');
    expect(confidenceFor(15)).toBeUndefined();
  });
});

describe('suggestLinks', () => {
  const changes = [
    commit({ sha: 'a'.repeat(40), message: 'Round limit checks', branch: 'feature/118-x' }),
    commit({ sha: 'b'.repeat(40), message: 'Bump version' }),
  ];

  it('suggests the likely issues, best first, and leaves out changes with no suggestion', () => {
    const out = suggestLinks(changes, [PAY_102, PAY_118], 'PAY', new Set());
    expect(out).toHaveLength(1);
    expect(out[0]!.change.sha).toBe('a'.repeat(40));
    expect(out[0]!.suggestions.map((s) => [s.key, s.confidence])).toEqual([['PAY-118', 'high']]);
  });

  it('never suggests a pair someone rejected', () => {
    const out = suggestLinks(changes, [PAY_118], 'PAY', new Set([`${'a'.repeat(40)}|PAY-118`]));
    expect(out).toEqual([]);
  });

  it('rejecting a PR does not hide a commit with the same id, and the other way round', () => {
    const asPr = { ...changes[0]!, prId: 60 };
    const prRejected = new Set([decisionKey('a'.repeat(40), 'PAY-118', 60)]);
    expect(prRejected.has(`${'a'.repeat(40)}|PAY-118`)).toBe(false);
    expect(suggestLinks([asPr], [PAY_118], 'PAY', prRejected)).toEqual([]);
    expect(suggestLinks([changes[0]!], [PAY_118], 'PAY', prRejected)).toHaveLength(1);
    const commitRejected = new Set([decisionKey('a'.repeat(40), 'PAY-118')]);
    expect(suggestLinks([asPr], [PAY_118], 'PAY', commitRejected)).toHaveLength(1);
  });

  it('keeps at most three suggestions per change', () => {
    const many = Array.from({ length: 5 }, (_, i) => ({
      key: `PAY-${i + 1}`,
      summary: 'Round limit checks',
      inProgress: false,
      files: [],
    }));
    const out = suggestLinks([changes[0]!], many, 'PAY', new Set());
    expect(out[0]!.suggestions).toHaveLength(3);
  });
});
