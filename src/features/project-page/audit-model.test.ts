import { describe, expect, it } from 'vitest';
import { dismiss } from '../../core/evidence/lifecycle';
import { pay102Assessed } from '../../../test/fixtures/records';
import { auditHistory, howSignedOff } from './audit-model';

describe('auditHistory', () => {
  it('tells versions, reasons, sign-offs and follow-ups, newest first', () => {
    const r = pay102Assessed();
    r.audit.push(
      {
        at: '2026-12-15T10:41:00Z',
        type: 'stale',
        detail: 'QA sign-off is now stale: the story changed',
      },
      {
        at: '2026-12-15T11:00:00Z',
        type: 'remediation',
        by: 'po-account',
        detail: 'Asked QA to re-check v3 (comment added)',
      },
      { at: '2026-12-15T10:40:00Z', type: 'version', detail: 'v3 recorded' },
    );
    const lines = auditHistory(r);
    expect(lines.map((l) => [l.label, l.text])).toEqual([
      ['Follow-up', 'Asked QA to re-check v3 (comment added)'],
      ['Out of date', 'QA sign-off is now stale: the story changed'],
      [
        'Story change',
        'Story changed to v3 (3 quick saves merged). Reason given: Compliance asked for a lower cap',
      ],
      ['Sign-off', 'QA signed off v2 on PR #41 at a1b2c3 (status QA Approved); now stale'],
      ['Story change', 'Story changed to v2'],
      ['Sign-off', 'Dev signed off v1 (status In Progress); replaced by a newer sign-off'],
      ['Story change', 'Story v1 first seen'],
    ]);
    expect(lines[0]!.by).toBe('po-account');
  });

  it('shows a "not material" decision with its reason', () => {
    const r = pay102Assessed();
    const i = r.evidence.findIndex((e) => e.kind === 'qa');
    r.evidence[i] = dismiss(r.evidence[i]!, {
      by: 'qa-account',
      at: '2026-12-16T08:00:00Z',
      reason: 'Only the wording changed for QA',
      currentVersion: 3,
    });
    expect(auditHistory(r)[0]).toMatchObject({
      kind: 'dismissal',
      text: 'QA sign-off kept: changes up to v3 marked not material. Reason: Only the wording changed for QA',
      by: 'qa-account',
    });
  });

  it('is empty without a record and never uses internal words', () => {
    expect(auditHistory(undefined)).toEqual([]);
    const text = auditHistory(pay102Assessed())
      .map((l) => `${l.label} ${l.text}`)
      .join(' ');
    expect(text).not.toMatch(/hash|baseline|evidence/i);
  });

  it('describes how a sign-off was recorded', () => {
    expect(howSignedOff('button')).toBe('Sign off button');
    expect(howSignedOff('pr:41:merged')).toBe('PR #41 merged');
  });
});
