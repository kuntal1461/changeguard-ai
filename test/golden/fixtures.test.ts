/**
 * Guards the worked examples themselves: the expected rule points must add up to the PRD totals.
 * In M1 (T-0602) the real golden tests run these fixtures through core/assess.ts.
 */
import { describe, expect, it } from 'vitest';
import { PAY_102 } from '../fixtures/pay-102';
import { PAY_118 } from '../fixtures/pay-118';

const sum = (rules: ReadonlyArray<{ points: number }>) => rules.reduce((t, r) => t + r.points, 0);

describe('worked example fixtures', () => {
  it('example A adds up to 94 Critical', () => {
    expect(sum(PAY_102.expected.rules)).toBe(PAY_102.expected.score);
    expect(PAY_102.expected.score).toBe(94);
  });

  it('example B adds up to 76 High', () => {
    expect(sum(PAY_118.expected.rules)).toBe(PAY_118.expected.score);
    expect(PAY_118.expected.score).toBe(76);
  });
});
