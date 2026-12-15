/**
 * Worked example B — implementation drift on PAY-118 "Round limit checks to two decimals".
 * Source: docs/architecture.md "Worked example B". Expected: 76, High.
 */
import type { CodeEvent, Evidence, RuleHit } from '../../src/core/types';

export const PAY_118 = {
  issueKey: 'PAY-118',
  projectKey: 'PAY',
  status: 'QA Approved',
  fixVersion: { name: '2.4', released: false },
  highRiskPaths: ['src/payment/**'],

  evidence: [
    {
      id: 'e1',
      kind: 'qa',
      by: 'qa-account',
      at: '2026-12-14T11:00:00Z',
      version: 1,
      codeBaseline: { shas: ['d4e5f6'], prs: [{ id: 57, headSha: 'd4e5f6' }] },
      source: 'status:QA Approved',
      state: 'valid',
    },
  ] satisfies Evidence[],

  codeEventsAfterQa: [
    {
      at: '2026-12-15T09:20:00Z',
      type: 'push',
      sha: '7a8b9c',
      author: 'dev-account',
      message: 'Refactor limit rounding',
      branch: 'PAY-118-rounding',
      files: ['src/payment/Rounding.java', 'src/payment/LimitValidator.java'],
      class: 'material',
      highRisk: true,
    },
    {
      at: '2026-12-15T09:45:00Z',
      type: 'pr-merged',
      sha: '7a8b9c',
      author: 'dev-account',
      prId: 57,
      files: ['src/payment/Rounding.java', 'src/payment/LimitValidator.java'],
      class: 'material',
      highRisk: true,
    },
  ] satisfies CodeEvent[],

  linkedTests: ['PAY-119', 'PAY-120'],

  expected: {
    score: 76,
    band: 'High' as const,
    rules: [
      {
        id: 'R1',
        points: 25,
        reason: 'QA approval covers code d4e5f6; commit 7a8b9c landed after it',
      },
      { id: 'R13', points: 20, reason: 'Material code change after QA sign-off (2 files)' },
      { id: 'R14', points: 10, reason: 'Touches high-risk path src/payment/' },
      { id: 'R7', points: 6, reason: '2 linked tests (PAY-119, PAY-120)' },
      { id: 'R8', points: 10, reason: 'Issue is in QA Approved' },
      { id: 'R9', points: 5, reason: 'Fix version 2.4 is unreleased' },
    ] satisfies RuleHit[],
  },
} as const;
