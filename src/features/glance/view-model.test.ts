import { describe, expect, it } from 'vitest';
import {
  pay102Assessed,
  pay102NotApproved,
  pay118Assessed,
  pay118Current,
} from '../../../test/fixtures/records';
import { glanceView } from './view-model';

const BANNED = /hash|baseline|evidence/i;
/** Short enough to read in a sidebar at a glance. */
const MAX_CAUSE = 90;

describe('glance (T-0902): is this approval still valid?', () => {
  it('PAY-102: red "Stale", QA approved v2 and the story is now v3', () => {
    expect(glanceView(pay102Assessed())).toEqual({
      state: 'stale',
      appearance: 'removed',
      label: 'Stale',
      cause: 'QA approved v2; the story is now v3.',
      risk: 'Risk 94 (Critical)',
    });
  });

  it('PAY-118: red "Stale", QA approved before the refactor commit', () => {
    expect(glanceView(pay118Assessed())).toEqual({
      state: 'stale',
      appearance: 'removed',
      label: 'Stale',
      cause: 'QA approved before 1 new commit (7a8b9c).',
      risk: 'Risk 76 (High)',
    });
  });

  it('PAY-118 before the refactor: green "Current"', () => {
    expect(glanceView(pay118Current())).toEqual({
      state: 'current',
      appearance: 'success',
      label: 'Current',
      cause: 'QA sign-off matches the current story and code.',
    });
  });

  it('only possibly stale: amber "Check"', () => {
    const r = pay118Current();
    r.evidence = r.evidence.map((e) => ({ ...e, state: 'possibly-stale' as const }));
    expect(glanceView(r)).toMatchObject({
      state: 'check',
      appearance: 'moved',
      label: 'Check',
      cause: 'QA approved v1; a parent item changed since. Check it still applies.',
    });
  });

  it('no sign-offs: grey "Not approved"', () => {
    expect(glanceView(pay102NotApproved())).toEqual({
      state: 'not-approved',
      appearance: 'default',
      label: 'Not approved',
      cause: 'No sign-offs yet.',
    });
  });

  it('never seen: grey "Not approved", pointing at the panel', () => {
    expect(glanceView(undefined)).toMatchObject({
      state: 'not-approved',
      cause: 'Not checked yet. Open the ChangeGuard panel to check it.',
    });
  });

  it('leads with QA and counts the rest', () => {
    const r = pay102Assessed();
    const qa = r.evidence.find((e) => e.kind === 'qa' && e.state === 'stale')!;
    r.evidence.unshift({ ...qa, id: 'e9', kind: 'product' });
    const g = glanceView(r);
    expect(g.cause).toMatch(/^QA /);
    expect(g.more).toBe('+1 more in the ChangeGuard panel.');
  });

  it('stale wins over check', () => {
    const r = pay102Assessed();
    const qa = r.evidence.find((e) => e.kind === 'qa' && e.state === 'stale')!;
    r.evidence.push({ ...qa, id: 'e9', kind: 'uat', state: 'possibly-stale' });
    expect(glanceView(r).state).toBe('stale');
  });

  it('every state is worded and coloured, short, and in plain language', () => {
    const views = [pay102Assessed(), pay118Assessed(), pay118Current(), pay102NotApproved()].map(
      glanceView,
    );
    expect(new Set(views.map((v) => v.appearance)).size).toBe(3);
    for (const v of [...views, glanceView(undefined)]) {
      expect(v.label).toMatch(/^(Stale|Check|Current|Not approved)$/);
      expect(v.cause.length).toBeLessThanOrEqual(MAX_CAUSE);
      expect([v.label, v.cause, v.more ?? '', v.risk ?? ''].join(' ')).not.toMatch(BANNED);
    }
  });
});
