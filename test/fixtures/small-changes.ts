/**
 * Harmless changes that must NOT make evidence stale (PRD "Typo fixes and test-only commits
 * stay quiet"; demo script step 6). Shared contract: change values only with your teammate.
 */
import type { CodeEvent } from '../../src/core/types';

/** A spelling fix in the description → cosmetic. */
export const TYPO_FIX = {
  issueKey: 'PAY-121',
  field: 'description' as const,
  before: 'Show the dialy limit on the transfer screen.',
  after: 'Show the daily limit on the transfer screen.',
  expected: { class: 'cosmetic' as const, makesStale: false },
};

/** A light reword of an AC item (≥ 90% word similarity) → editorial; the AC id is kept. */
export const REWORD = {
  issueKey: 'PAY-122',
  field: 'acceptanceCriteria' as const,
  acId: 'AC-2',
  before:
    'The customer sees the remaining daily limit on the transfer screen before they confirm the payment.',
  after:
    'The customer sees the remaining daily limit on the transfer screen before they confirm a payment.',
  expected: { class: 'editorial' as const, makesStale: false },
};

/** A commit that only touches tests and docs on PAY-118's branch → minor. */
export const TEST_ONLY_COMMIT = {
  issueKey: 'PAY-118',
  event: {
    at: '2026-12-15T09:05:00Z',
    type: 'push',
    sha: '9c0d1e',
    author: 'dev-account',
    message: 'PAY-118 add rounding tests',
    branch: 'PAY-118-rounding',
    files: ['src/test/java/com/pay/RoundingTest.java', 'docs/limits.md'],
    class: 'minor',
    highRisk: false,
  } satisfies CodeEvent,
  expected: { class: 'minor' as const, makesStale: false },
};
