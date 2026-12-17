import { describe, expect, it } from 'vitest';
import { staleStoryWorld } from '../../test/fixtures/stale-story';
import { lowered, markRuleNotRelevant, undoableFeedback, undoRuleFeedback } from './rule-feedback';

describe('"Not relevant here" (T-0603)', () => {
  it('lowers the rule weight by 0.25 for the project, re-scores and logs it', async () => {
    const w = staleStoryWorld();
    await w.makeStale();
    w.clock.now = '2026-12-16T12:30:00Z';
    const r = await markRuleNotRelevant(w.deps, {
      issueId: '1',
      accountId: 'qa-account',
      rule: 'R4',
    });
    expect(r).toMatchObject({ outcome: 'lowered', rule: 'R4', from: 1, to: 0.75 });
    expect((await w.deps.config.getProject('PAY')).ruleWeights.R4).toBe(0.75);
    // 66 with R4 at 20 → R4 at 15 → 61.
    expect(r.record?.assessment?.score).toBe(61);
    expect(r.record?.audit.at(-1)).toEqual({
      at: '2026-12-16T12:30:00Z',
      type: 'rule-feedback',
      by: 'qa-account',
      detail: 'R4 marked not relevant here; its weight in this project went from 1 to 0.75',
    });
    const log = await w.deps.feedback.list('PAY');
    expect(log).toMatchObject([
      { rule: 'R4', from: 1, to: 0.75, by: 'qa-account', issueKey: 'PAY-1' },
    ]);
  });

  it('undo restores the weight and the score, and is logged', async () => {
    const w = staleStoryWorld();
    await w.makeStale();
    await markRuleNotRelevant(w.deps, { issueId: '1', accountId: 'qa-account', rule: 'R4' });
    const [entry] = undoableFeedback(await w.deps.feedback.list('PAY'), '1', 'qa-account');
    expect(undoableFeedback(await w.deps.feedback.list('PAY'), '1', 'other')).toEqual([]);
    w.clock.now = '2026-12-16T12:31:00Z';
    const r = await undoRuleFeedback(w.deps, {
      issueId: '1',
      accountId: 'qa-account',
      feedbackId: entry!.id,
    });
    expect(r).toMatchObject({ outcome: 'undone', rule: 'R4', from: 0.75, to: 1 });
    expect(r.record?.assessment?.score).toBe(66);
    expect(r.record?.audit.at(-1)).toMatchObject({ type: 'undo', by: 'qa-account' });
    expect(undoableFeedback(await w.deps.feedback.list('PAY'), '1', 'qa-account')).toEqual([]);
    // A second undo does nothing.
    expect(
      (
        await undoRuleFeedback(w.deps, {
          issueId: '1',
          accountId: 'qa-account',
          feedbackId: entry!.id,
        })
      ).outcome,
    ).toBe('nothing-to-do');
  });

  it('is refused for people who cannot edit the issue (checked on the server)', async () => {
    const w = staleStoryWorld({ canEdit: false });
    await w.makeStale();
    const r = await markRuleNotRelevant(w.deps, { issueId: '1', accountId: 'viewer', rule: 'R4' });
    expect(r.outcome).toBe('forbidden');
    expect((await w.deps.config.getProject('PAY')).ruleWeights.R4).toBe(1);
    expect(await w.deps.feedback.list('PAY')).toEqual([]);
  });

  it('only rules that fired on this issue can be marked', async () => {
    const w = staleStoryWorld();
    await w.makeStale();
    const r = await markRuleNotRelevant(w.deps, { issueId: '1', accountId: 'qa', rule: 'R13' });
    expect(r.outcome).toBe('not-fired');
  });

  it('weights go down in 0.25 steps and stop at 0', () => {
    expect([1, 0.75, 0.5, 0.25, 0, 0.1].map(lowered)).toEqual([0.75, 0.5, 0.25, 0, 0, 0]);
  });
});
