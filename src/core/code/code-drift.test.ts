import { describe, expect, it } from 'vitest';
import { codeDriftFor } from './code-drift';
import { PAY_118 } from '../../../test/fixtures/pay-118';
import { TEST_ONLY_COMMIT } from '../../../test/fixtures/small-changes';
import type { CodeEvent, Evidence } from '../types';
import { DEFAULT_MINOR_PATHS } from '../../shared/config/defaults';

const paths = { minorPaths: DEFAULT_MINOR_PATHS, highRiskPaths: [...PAY_118.highRiskPaths] };
const qa = PAY_118.evidence[0] as Evidence;
const events = PAY_118.codeEventsAfterQa as unknown as CodeEvent[];

describe('codeDriftFor', () => {
  it('reproduces worked example B: commit 7a8b9c after QA, 2 files, high-risk', () => {
    const drift = codeDriftFor(qa, events, paths);
    expect(drift).toMatchObject({
      stale: true,
      first: { sha: '7a8b9c', at: '2026-12-15T09:20:00Z' },
      shas: ['7a8b9c'],
      files: ['src/payment/Rounding.java', 'src/payment/LimitValidator.java'],
      unknownFiles: false,
      highRiskFiles: ['src/payment/Rounding.java', 'src/payment/LimitValidator.java'],
    });
    expect(drift.material).toHaveLength(1); // the push and the merge of the same commit count once
  });

  it('does not count a merge of the approved head as drift', () => {
    const merge: CodeEvent = {
      at: '2026-12-15T08:00:00Z',
      type: 'pr-merged',
      sha: 'd4e5f6',
      prId: 57,
      files: ['src/payment/Rounding.java'],
      class: 'material',
      highRisk: true,
    };
    expect(codeDriftFor(qa, [merge], paths)).toMatchObject({
      stale: false,
      material: [],
      shas: [],
    });
  });

  it('keeps evidence valid after a test-only commit', () => {
    const drift = codeDriftFor(qa, [TEST_ONLY_COMMIT.event], paths);
    expect(drift.stale).toBe(false);
    expect(drift.minor.map((e) => e.sha)).toEqual(['9c0d1e']);
  });

  it('uses the push file list when a PR update for the same commit arrived first', () => {
    const prUpdated: CodeEvent = {
      at: '2026-12-15T10:00:01Z',
      type: 'pr-updated',
      sha: 'abc1234def',
      prId: 3,
      class: 'material',
      highRisk: false,
    };
    const push: CodeEvent = {
      at: '2026-12-15T10:00:03Z',
      type: 'push',
      sha: 'abc1234',
      branch: 'docs/PAY-19-notes',
      files: ['docs/merge-check-test.md'],
      class: 'minor',
      highRisk: false,
    };
    const drift = codeDriftFor(qa, [prUpdated, push], paths);
    expect(drift).toMatchObject({ stale: false, unknownFiles: false });
    expect(drift.minor).toHaveLength(1);
    expect(drift.minor[0]!.files).toEqual(['docs/merge-check-test.md']);
  });

  it('ignores events before or at the sign-off time', () => {
    const before = { ...events[0]!, at: qa.at };
    expect(codeDriftFor(qa, [before], paths).stale).toBe(false);
  });

  it('counts a commit timed before the sign-off but newer than the approved branch head', () => {
    // pushed after the sign-off with an earlier commit time: QA saw "head", not "late"
    const on = (sha: string, at: string): CodeEvent => ({
      at,
      type: 'push',
      sha,
      branch: 'PAY-118-rounding',
      class: 'material',
      highRisk: false,
    });
    const signedOff: Evidence = {
      ...qa,
      at: '2026-12-15T10:00:00Z',
      codeBaseline: { shas: ['head1'], prs: [] },
    };
    const list = [on('head1', '2026-12-15T08:00:00Z'), on('late1', '2026-12-15T09:00:00Z')];
    expect(codeDriftFor(signedOff, list, paths)).toMatchObject({ stale: true, shas: ['late1'] });
    // older than the approved head: QA already had it
    const older = [on('head1', '2026-12-15T08:00:00Z'), on('old1', '2026-12-15T07:00:00Z')];
    expect(codeDriftFor(signedOff, older, paths).stale).toBe(false);
    // after a "not material" dismissal, only time counts (the dismissal accepted the code)
    const dismissed: Evidence = {
      ...signedOff,
      dismissal: {
        by: 'qa',
        at: '2026-12-15T11:00:00Z',
        reason: 'ok',
        version: signedOff.version,
        prior: { state: 'stale' },
      },
    };
    expect(codeDriftFor(dismissed, list, paths).stale).toBe(false);
  });

  it('treats an unknown file list as material', () => {
    const push: CodeEvent = {
      at: '2026-12-15T10:00:00Z',
      type: 'push',
      sha: 'bb1',
      class: 'minor',
      highRisk: false,
    };
    expect(codeDriftFor(qa, [push], paths)).toMatchObject({
      stale: true,
      unknownFiles: true,
      files: [],
    });
  });

  it('re-classifies with the current path settings instead of the stored class', () => {
    const push: CodeEvent = { ...events[0]!, files: ['docs/x.md'], class: 'material' };
    expect(codeDriftFor(qa, [push], paths).stale).toBe(false);
  });

  it('only applies to QA, product and UAT evidence', () => {
    expect(codeDriftFor({ ...qa, kind: 'dev-start' }, events, paths).stale).toBe(false);
    expect(codeDriftFor({ ...qa, kind: 'product' }, events, paths).stale).toBe(true);
    expect(codeDriftFor({ ...qa, kind: 'uat' }, events, paths).stale).toBe(true);
  });

  it('ignores code changes a dismissal already covered', () => {
    const dismissed: Evidence = {
      ...qa,
      dismissal: {
        by: 'qa',
        at: '2026-12-15T10:00:00Z',
        reason: 'Refactor only',
        version: 1,
        prior: { state: 'stale' },
      },
    };
    expect(codeDriftFor(dismissed, events, paths).stale).toBe(false);
  });

  it('lists drift in time order even if events arrive out of order', () => {
    const later: CodeEvent = { ...events[0]!, sha: 'zz9', at: '2026-12-16T09:00:00Z' };
    expect(codeDriftFor(qa, [later, events[0]!], paths).shas).toEqual(['7a8b9c', 'zz9']);
  });
});
