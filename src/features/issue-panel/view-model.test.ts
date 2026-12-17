import { describe, expect, it } from 'vitest';
import {
  pay102Assessed,
  pay102NotApproved,
  pay118Assessed,
  pay118Current,
} from '../../../test/fixtures/records';
import type { IssueRecord } from '../../core/types';
import { headlineFor, panelView, tabsFor } from './view-model';

const BANNED = /hash|baseline|evidence/i;

describe('headline (T-0802)', () => {
  it('PAY-102: red "QA sign-off is stale", the story changed v2 → v3, with the reason', () => {
    expect(headlineFor(pay102Assessed())).toEqual({
      state: 'stale',
      tone: 'red',
      title: 'QA sign-off is stale',
      lines: [
        'QA approved v2; the story changed since: v2 → v3. Reason given: Compliance asked for a lower cap.',
      ],
      risk: 'Risk 94 (Critical)',
    });
  });

  it('PAY-118: red, names commit 7a8b9c and the two payment files', () => {
    expect(headlineFor(pay118Assessed())).toMatchObject({
      state: 'stale',
      tone: 'red',
      title: 'QA sign-off is stale',
      lines: [
        'QA sign-off came before new code: 1 commit after sign-off (7a8b9c), touching src/payment/Rounding.java and src/payment/LimitValidator.java.',
      ],
      risk: 'Risk 76 (High)',
    });
  });

  it('is amber when the stale sign-off scores Low or Medium', () => {
    const r = pay102Assessed();
    r.assessment = { ...r.assessment!, score: 30, band: 'Medium' };
    expect(headlineFor(r)).toMatchObject({ tone: 'amber', title: 'QA sign-off is stale' });
  });

  it('is amber "may be out of date" when a sign-off is only possibly stale', () => {
    const r = pay118Current();
    r.evidence = r.evidence.map((e) => ({ ...e, state: 'possibly-stale' as const }));
    expect(headlineFor(r)).toMatchObject({
      tone: 'amber',
      title: 'QA sign-off may be out of date',
      lines: ['QA approved v1; a parent item changed since. Check whether it still applies.'],
    });
  });

  it('names every stale role in one title', () => {
    const r = pay102Assessed();
    const qa = r.evidence.find((e) => e.kind === 'qa')!;
    r.evidence.push({ ...qa, id: 'e3', kind: 'product' });
    expect(headlineFor(r).title).toBe('QA and Product sign-offs are stale');
  });

  it('PAY-118 before the refactor: green, each sign-off with version and code', () => {
    expect(headlineFor(pay118Current())).toEqual({
      state: 'current',
      tone: 'green',
      title: 'Sign-offs current',
      lines: ['QA · v1 · PR #57 at d4e5f6'],
      people: ['qa-account'],
    });
  });

  it('no sign-offs: grey "Not yet approved"', () => {
    expect(headlineFor(pay102NotApproved())).toMatchObject({
      state: 'not-approved',
      tone: 'grey',
      title: 'Not yet approved',
    });
  });

  it('a superseded sign-off alone counts as not yet approved', () => {
    const r = pay102NotApproved();
    r.evidence = pay102Assessed().evidence.filter((e) => e.state === 'superseded');
    expect(headlineFor(r).state).toBe('not-approved');
  });

  it('never says hash, baseline or evidence', () => {
    for (const r of [pay102Assessed(), pay118Assessed(), pay118Current(), pay102NotApproved()]) {
      const h = headlineFor(r);
      expect([h.title, ...h.lines, h.risk ?? ''].join(' ')).not.toMatch(BANNED);
    }
  });
});

describe('panel view (T-0801)', () => {
  it('PAY-102: the requirement lane turns red after QA', () => {
    const view = panelView(pay102Assessed());
    expect(view.version).toEqual({ v: 3, at: '2026-12-15T10:40:00Z', saves: 3 });
    const stale = view.timeline.columns.filter((c) => c.stale).map((c) => c.label);
    expect(stale).toEqual(['QA', 'v3']);
  });

  it('PAY-118: the code lane turns red after QA, at commit 7a8b9c', () => {
    const view = panelView(pay118Assessed());
    const code = view.timeline.columns.filter((c) => c.kind === 'code');
    expect(code.map((c) => [c.label, c.stale])).toEqual([
      ['7a8b9c', true],
      ['7a8b9c', true],
    ]);
    expect(view.timeline.staleSummary).toContain('code changed');
  });

  it('passes the hidden count through', () => {
    expect(panelView(pay102Assessed(), 2).hidden).toBe(2);
  });
});

describe('tabs', () => {
  it('What changed: from the version QA approved to now', () => {
    const t = tabsFor(pay102Assessed());
    expect(t.whatChanged).toEqual({
      title: 'Changes from v2 to v3',
      changes: [
        {
          field: 'Description',
          before: 'Maximum transaction amount is ₹1,00,000.',
          after: 'Maximum transaction amount is ₹50,000. Premium customers are exempt.',
        },
      ],
    });
  });

  it('What changed is empty for a story with one version', () => {
    expect(tabsFor(pay118Current()).whatChanged).toBeNull();
  });

  it('Code: newest first, with files and high-risk flag', () => {
    const t = tabsFor(pay118Assessed());
    expect(t.code.map((c) => c.label)).toEqual(['merged PR #57', 'push: Refactor limit rounding']);
    expect(t.code[1]).toMatchObject({ sha: '7a8b9c', minor: false, highRisk: true });
  });

  it('Impact, Echoes and Risk come from the assessment', () => {
    const t = tabsFor(pay102Assessed());
    expect(t.impact[0]).toEqual({
      kind: 'test',
      action: 'Retest',
      name: 'PAY-110',
      key: 'PAY-110',
    });
    expect(t.impact).toHaveLength(8);
    expect(t.echoes.map((e) => e.name)).toEqual(['PAY-130', 'Payment limits spec']);
    expect(t.risk.score).toBe(94);
    expect(t.risk.rules.map((r) => r.id)).toEqual([
      'R1',
      'R4',
      'R5',
      'R7',
      'R8',
      'R9',
      'R11',
      'R12',
    ]);
  });

  it('History: newest first', () => {
    const r: IssueRecord = {
      ...pay102Assessed(),
      audit: [
        { at: '2026-12-14T00:00:00Z', type: 'evidence', detail: 'QA signed off v2' },
        { at: '2026-12-15T00:00:00Z', type: 'stale', detail: 'QA sign-off is now stale' },
      ],
    };
    expect(tabsFor(r).history.map((h) => h.detail)).toEqual([
      'QA sign-off is now stale',
      'QA signed off v2',
    ]);
  });
});
