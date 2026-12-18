import { describe, expect, it } from 'vitest';
import { pay102Assessed, pay118Assessed, pay118Current } from '../../../test/fixtures/records';
import type { IssueRecord } from '../types';
import { findingFingerprint, graphFinding, MAX_FINDING_READERS } from './graph-finding';

describe('graphFinding', () => {
  it('summarises a stale QA sign-off from a requirement change', () => {
    const f = graphFinding(pay102Assessed());
    expect(f).toMatchObject({
      issueId: pay102Assessed().issueId,
      issueKey: 'PAY-102',
      roles: ['QA'],
      state: 'stale',
      causes: ['requirement'],
    });
    expect(f?.band).toBe(pay102Assessed().assessment?.band);
    expect(f?.score).toBe(pay102Assessed().assessment?.score);
  });

  it('names the code state for a code-stale sign-off', () => {
    const r = pay118Assessed();
    const f = graphFinding(r);
    expect(f?.causes).toEqual(['code']);
    expect(f?.codeState).toBe(r.code.events[r.code.events.length - 1]?.sha);
  });

  it('has no finding when every sign-off is current', () => {
    expect(graphFinding(pay118Current())).toBeUndefined();
  });

  it('has no finding without an assessment', () => {
    const r: IssueRecord = { ...pay102Assessed(), assessment: undefined };
    expect(graphFinding(r)).toBeUndefined();
  });

  it('marks a sign-off that may be out of date as "check", and stale wins', () => {
    const r = pay102Assessed();
    r.evidence = r.evidence.map((e) =>
      e.state === 'stale' ? { ...e, state: 'possibly-stale' as const, staleCause: undefined } : e,
    );
    const check = graphFinding(r);
    expect(check?.state).toBe('check');
    expect(check?.causes).toEqual([]);

    const qa = r.evidence.find((e) => e.kind === 'qa')!;
    r.evidence.push({ ...qa, id: 'p1', kind: 'product', state: 'stale', staleCause: 'design' });
    const both = graphFinding(r);
    expect(both?.state).toBe('stale');
    expect(both?.roles).toEqual(['Product', 'QA']);
    expect(both?.causes).toEqual(['design']);
  });

  it('ignores superseded sign-offs', () => {
    const r = pay102Assessed();
    r.evidence = r.evidence.map((e) => ({ ...e, state: 'superseded' as const }));
    expect(graphFinding(r)).toBeUndefined();
  });
});

describe('findingFingerprint', () => {
  const f = graphFinding(pay102Assessed())!;

  it('is stable for the same finding, connection and readers in any order', () => {
    expect(findingFingerprint(f, ['b', 'a'], 'c1')).toBe(findingFingerprint(f, ['a', 'b'], 'c1'));
  });

  it('changes with the version, the code state, the readers and the connection', () => {
    const base = findingFingerprint(f, ['a'], 'c1');
    expect(findingFingerprint({ ...f, version: f.version + 1 }, ['a'], 'c1')).not.toBe(base);
    expect(findingFingerprint({ ...f, codeState: 'other' }, ['a'], 'c1')).not.toBe(base);
    expect(findingFingerprint(f, ['a', 'z'], 'c1')).not.toBe(base);
    expect(findingFingerprint(f, ['a'], 'c2')).not.toBe(base);
  });

  it('keeps the reader cap under the graph limit of 500 principals', () => {
    expect(MAX_FINDING_READERS).toBeLessThanOrEqual(500);
  });
});
