import { describe, expect, it } from 'vitest';
import { deploymentDrift } from './deploy-drift';
import type { CodeEvent, Evidence } from '../types';

const qa: Evidence = {
  id: 'e1',
  kind: 'qa',
  by: 'priya',
  at: '2026-12-15T08:00:00Z',
  version: 2,
  codeBaseline: { shas: ['d4e5f6a7b8c9'], prs: [{ id: 41, headSha: 'd4e5f6a7b8c9' }] },
  source: 'status:QA Approved',
  state: 'valid',
};
const ev = (sha: string, at: string): CodeEvent => ({
  at,
  type: 'push',
  sha,
  class: 'material',
  highRisk: false,
});
const events = [
  ev('d4e5f6a7b8c9', '2026-12-15T07:00:00Z'), // approved head
  ev('7a8b9c0d1e2f', '2026-12-15T09:20:00Z'), // after QA
  ev('99aa88bb77cc', '2026-12-15T12:00:00Z'), // after QA, after the deploy
];

describe('deploymentDrift (R17)', () => {
  it('lists commits after QA sign-off that a successful deployment contains (by time)', () => {
    const d = deploymentDrift([qa], events, [{ state: 'SUCCESSFUL', at: '2026-12-15T10:00:00Z' }]);
    expect(d).toEqual({ shas: ['7a8b9c0'], inferred: true });
  });

  it('uses the deployment commit list when the graph gives one', () => {
    const d = deploymentDrift([qa], events, [
      { state: 'successful', at: '2026-12-15T10:00:00Z', commits: ['99aa88bb77cc'] },
    ]);
    expect(d).toEqual({ shas: ['99aa88b'] });
  });

  it('does not infer membership when a registered query returned an empty commit list', () => {
    expect(
      deploymentDrift([qa], events, [
        { state: 'SUCCESSFUL', at: '2026-12-16T00:00:00Z', commits: [] },
      ]),
    ).toBeUndefined();
  });

  it('ignores failed or unknown deployments, and commits in the approved code', () => {
    expect(
      deploymentDrift([qa], events, [
        { state: 'FAILED', at: '2026-12-16T00:00:00Z' },
        { at: '2026-12-16T00:00:00Z' },
      ]),
    ).toBeUndefined();
    expect(
      deploymentDrift([qa], [events[0]!], [{ state: 'SUCCESSFUL', at: '2026-12-16T00:00:00Z' }]),
    ).toBeUndefined();
  });

  it('is quiet with no QA sign-off, no deployments, or only superseded QA', () => {
    const ok = [{ state: 'SUCCESSFUL', at: '2026-12-16T00:00:00Z' }];
    expect(deploymentDrift([], events, ok)).toBeUndefined();
    expect(deploymentDrift([qa], events, [])).toBeUndefined();
    expect(deploymentDrift([{ ...qa, state: 'superseded' }], events, ok)).toBeUndefined();
  });

  it('counts from the newest QA sign-off and from a later dismissal', () => {
    const newer = { ...qa, id: 'e2', at: '2026-12-15T10:00:00Z' };
    const ok = [{ state: 'SUCCESSFUL', at: '2026-12-16T00:00:00Z' }];
    expect(deploymentDrift([qa, newer], events, ok)).toEqual({ shas: ['99aa88b'], inferred: true });
    const dismissed: Evidence = {
      ...qa,
      dismissal: {
        by: 'priya',
        at: '2026-12-15T11:00:00Z',
        reason: 'formatting',
        version: 2,
        prior: { state: 'stale' },
      },
    };
    expect(deploymentDrift([dismissed], events, ok)).toEqual({ shas: ['99aa88b'], inferred: true });
  });
});
