import { describe, expect, it } from 'vitest';
import { staleStoryWorld } from '../../test/fixtures/stale-story';
import { headlineFor } from '../features/issue-panel/view-model';
import {
  markNotMaterial,
  undoableDismissal,
  undoableReapproval,
  undoNotMaterial,
  undoReapproval,
} from './review-decisions';
import { signOffVersion } from './sign-off-version';

const tone = async (w: ReturnType<typeof staleStoryWorld>) =>
  headlineFor((await w.deps.records.load('PAY', '1'))!).tone;

describe('mark as not material (T-1003)', () => {
  it('red → green → (undo) red, with history entries', async () => {
    const w = staleStoryWorld();
    await w.makeStale();
    expect(await tone(w)).toBe('red');

    w.clock.now = '2026-12-16T12:05:00Z';
    const done = await markNotMaterial(w.deps, {
      issueId: '1',
      accountId: 'po-account',
      reason: '  Only the wording changed ',
    });
    expect(done.outcome).toBe('done');
    expect(done.record.evidence[0]).toMatchObject({
      state: 'valid',
      dismissal: { by: 'po-account', reason: 'Only the wording changed', version: 2 },
    });
    expect(await tone(w)).toBe('green');
    expect(done.record.assessment?.score).toBe(0);

    w.clock.now = '2026-12-16T12:06:00Z';
    expect((await undoNotMaterial(w.deps, { issueId: '1', accountId: 'po-account' })).outcome).toBe(
      'done',
    );
    expect(await tone(w)).toBe('red');
    const audit = (await w.deps.records.load('PAY', '1'))!.audit.slice(-2);
    expect(audit).toEqual([
      {
        at: '2026-12-16T12:05:00Z',
        type: 'dismissal',
        by: 'po-account',
        detail: 'QA change on v2 marked as not material: Only the wording changed',
      },
      {
        at: '2026-12-16T12:06:00Z',
        type: 'undo',
        by: 'po-account',
        detail: 'Undid "not material" for QA; the sign-off is out of date again',
      },
    ]);
  });

  it('needs a reason', async () => {
    const w = staleStoryWorld();
    await w.makeStale();
    await expect(
      markNotMaterial(w.deps, { issueId: '1', accountId: 'po', reason: '   ' }),
    ).rejects.toThrow();
    expect(await tone(w)).toBe('red');
  });

  it('only the person who decided can undo it', async () => {
    const w = staleStoryWorld();
    await w.makeStale();
    const { record } = await markNotMaterial(w.deps, {
      issueId: '1',
      accountId: 'po-account',
      reason: 'Fine',
    });
    expect(undoableDismissal(record, 'po-account')).not.toBeNull();
    expect(undoableDismissal(record, 'someone-else')).toBeNull();
    expect(
      (await undoNotMaterial(w.deps, { issueId: '1', accountId: 'someone-else' })).outcome,
    ).toBe('nothing-to-do');
    expect(await tone(w)).toBe('green');
  });

  it('does nothing when no sign-off is out of date', async () => {
    const w = staleStoryWorld();
    await signOffVersion(w.deps, { issueId: '1', accountId: 'qa-account', role: 'qa' });
    expect(
      (await markNotMaterial(w.deps, { issueId: '1', accountId: 'po', reason: 'x' })).outcome,
    ).toBe('nothing-to-do');
  });
});

describe('re-approve current state and undo (T-1003)', () => {
  it('red → green → (undo) red, with history entries', async () => {
    const w = staleStoryWorld();
    await w.makeStale();
    w.clock.now = '2026-12-16T12:10:00Z';
    const { record } = await signOffVersion(w.deps, {
      issueId: '1',
      accountId: 'qa-account',
      role: 'qa',
    });
    expect(await tone(w)).toBe('green');
    expect(record.audit.at(-1)?.type).toBe('reapproval');
    expect(undoableReapproval(record, 'qa-account')?.version).toBe(2);
    expect(undoableReapproval(record, 'po-account')).toBeNull();

    w.clock.now = '2026-12-16T12:11:00Z';
    const undone = await undoReapproval(w.deps, { issueId: '1', accountId: 'qa-account' });
    expect(undone.outcome).toBe('done');
    expect(await tone(w)).toBe('red');
    expect(undone.record.evidence).toHaveLength(1);
    expect(undone.record.evidence[0]).toMatchObject({ state: 'stale', version: 1 });
    expect(undone.record.audit.at(-1)).toEqual({
      at: '2026-12-16T12:11:00Z',
      type: 'undo',
      by: 'qa-account',
      detail: 'Undid the QA re-approval of v2; the earlier sign-off is out of date again',
    });
  });

  it('a first sign-off (nothing stale before) is not offered as an undo', async () => {
    const w = staleStoryWorld();
    const { record } = await signOffVersion(w.deps, {
      issueId: '1',
      accountId: 'qa-account',
      role: 'qa',
    });
    expect(undoableReapproval(record, 'qa-account')).toBeNull();
  });
});
