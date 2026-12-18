import { describe, expect, it } from 'vitest';
import { PAY_102 } from '../../../test/fixtures/pay-102';
import { PAY_118 } from '../../../test/fixtures/pay-118';
import { LIMIT_STORY, ROUNDING_STORY } from './demo-content';

describe('demo content (T-1602)', () => {
  it('matches worked example A', () => {
    expect(LIMIT_STORY.v2).toBe(PAY_102.descriptionV2);
    expect(LIMIT_STORY.v3).toBe(PAY_102.descriptionV3);
    expect(LIMIT_STORY.reason).toBe(PAY_102.v3Reason);
    expect(LIMIT_STORY.tests).toHaveLength(PAY_102.linkedTests.length);
  });

  it('matches worked example B', () => {
    expect(ROUNDING_STORY.tests).toHaveLength(PAY_118.linkedTests.length);
    expect(ROUNDING_STORY.driftCommit.files.every((f) => f.startsWith('src/payment/'))).toBe(true);
  });
});
