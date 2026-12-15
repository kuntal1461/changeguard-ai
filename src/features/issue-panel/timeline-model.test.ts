import { describe, expect, it } from 'vitest';
import { buildTimeline } from './timeline-model';
import { SAMPLE_CODE_DRIFT, SAMPLE_REQUIREMENT_DRIFT } from './timeline-sample';

describe('two-lane timeline model', () => {
  it('orders every moment in time', () => {
    const { columns } = buildTimeline(SAMPLE_REQUIREMENT_DRIFT);
    expect(columns.map((c) => c.label)).toEqual(['v1', 'Dev', 'v2', 'a1b2c3d', 'QA', 'v3']);
  });

  it('marks the requirement lane red after a stale QA sign-off (example A)', () => {
    const { columns, staleSummary } = buildTimeline(SAMPLE_REQUIREMENT_DRIFT);
    const stale = columns.filter((c) => c.stale).map((c) => c.label);
    expect(stale).toEqual(['QA', 'v3']);
    expect(staleSummary).toBe('QA sign-off is stale: the story changed after v2 was approved');
  });

  it('marks only material code after QA red, not a tests-only commit (example B)', () => {
    const { columns, staleSummary } = buildTimeline(SAMPLE_CODE_DRIFT);
    const code = columns.filter((c) => c.kind === 'code');
    expect(code.map((c) => [c.detail, c.stale])).toEqual([
      ['push · PR #57', false],
      ['tests only', false],
      ['push: Refactor limit rounding', true],
      ['merged PR #57', true],
    ]);
    expect(staleSummary).toBe('QA sign-off is stale: the code changed after it was tested');
  });

  it('has no stale run and no summary when every sign-off is current', () => {
    const current = {
      ...SAMPLE_REQUIREMENT_DRIFT,
      signOffs: SAMPLE_REQUIREMENT_DRIFT.signOffs.map((s) => ({ ...s, stale: false })),
    };
    const { columns, staleSummary } = buildTimeline(current);
    expect(columns.some((c) => c.stale)).toBe(false);
    expect(staleSummary).toBeNull();
  });
});
