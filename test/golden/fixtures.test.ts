/**
 * Guards the worked examples themselves: the expected rule points must add up to the PRD totals.
 * In M1 (T-0602) the real golden tests run these fixtures through core/assess.ts.
 */
import { describe, expect, it } from 'vitest';
import { PAY_102 } from '../fixtures/pay-102';
import { PAY_118 } from '../fixtures/pay-118';
import { REWORD, TEST_ONLY_COMMIT, TYPO_FIX } from '../fixtures/small-changes';
import { classifyChange } from '../../src/core/requirement/classify';
import { buildAcItems } from '../../src/core/requirement/ac-items';
import { diffVersions } from '../../src/core/requirement/diff';
import { AC_MATCH_SIMILARITY, CLASSIFY_CONFIG } from '../../src/shared/config/defaults';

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

  it('example A description change is material with the expected numbers and conditions', () => {
    const [d] = diffVersions(
      { fields: { description: PAY_102.descriptionV2 } },
      { fields: { description: PAY_102.descriptionV3 } },
    );
    const out = classifyChange(d!, CLASSIFY_CONFIG);
    expect(out.class).toBe('material');
    expect(out.numbers).toEqual(PAY_102.expected.numbers);
    expect(out.conditions).toEqual(PAY_102.expected.conditions);
  });

  it('the typo fix is cosmetic', () => {
    const [d] = diffVersions(
      { fields: { [TYPO_FIX.field]: TYPO_FIX.before } },
      { fields: { [TYPO_FIX.field]: TYPO_FIX.after } },
    );
    expect(classifyChange(d!, CLASSIFY_CONFIG).class).toBe(TYPO_FIX.expected.class);
  });

  it('the reword keeps its AC id and is editorial', () => {
    const before = buildAcItems(
      `- First item\n- ${REWORD.before}`,
      undefined,
      AC_MATCH_SIMILARITY,
    )!;
    const after = buildAcItems(`- First item\n- ${REWORD.after}`, before, AC_MATCH_SIMILARITY)!;
    expect(after[1]!.id).toBe(REWORD.acId);
    const diffs = diffVersions({ fields: {}, acItems: before }, { fields: {}, acItems: after });
    expect(diffs).toHaveLength(1);
    expect(classifyChange(diffs[0]!, CLASSIFY_CONFIG).class).toBe(REWORD.expected.class);
  });

  it('the test-only commit is marked minor and touches no high-risk path', () => {
    expect(TEST_ONLY_COMMIT.event.class).toBe(TEST_ONLY_COMMIT.expected.class);
    expect(TEST_ONLY_COMMIT.event.highRisk).toBe(false);
  });
});
