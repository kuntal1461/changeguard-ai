import { describe, expect, it } from 'vitest';
import {
  pay102Assessed,
  pay102NotApproved,
  pay118Assessed,
  pay118Current,
} from '../../../test/fixtures/records';
import type { IssueRecord } from '../../core/types';
import { TAB_ORDER } from './role';
import {
  comparisonKey,
  draftTestsFor,
  headlineFor,
  nudgeFor,
  panelView,
  ROVO_AGENT,
  signOffControl,
  STATUS_MARK,
  tabsFor,
  timelineInput,
  tourFor,
} from './view-model';
import { copy } from '../../shared/copy';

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

  it('says a linked design changed when the "check" comes from a design edit', () => {
    const r = pay118Current();
    r.evidence = r.evidence.map((e) => ({
      ...e,
      state: 'possibly-stale' as const,
      staleCause: 'design' as const,
    }));
    expect(headlineFor(r).lines).toEqual([
      'QA approved v1; a linked design changed since. Check whether it still applies.',
    ]);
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

describe('tabs (T-0804)', () => {
  it('What changed: defaults to the version QA approved → now, with the words and numbers', () => {
    const t = tabsFor(pay102Assessed()).whatChanged;
    expect(t.from).toBe(2);
    expect(t.to).toBe(3);
    expect(t.empty).toBeNull();
    expect(t.versions).toEqual([
      { v: 1, label: 'v1' },
      { v: 2, label: 'v2 (QA approved)' },
      { v: 3, label: 'v3 (current)' },
    ]);
    expect(t.comparisons[comparisonKey(2, 3)]).toEqual({
      title: 'Changes from v2 to v3',
      changes: [
        {
          field: 'Description',
          before: 'Maximum transaction amount is ₹1,00,000.',
          after: 'Maximum transaction amount is ₹50,000. Premium customers are exempt.',
          removed: ['1,00,000'],
          added: ['50,000', 'Premium customers are exempt.'],
          numbers: 'Numbers changed: 1,00,000 → 50,000',
        },
      ],
    });
  });

  it('What changed: the picker can compare any two stored versions (FR-19)', () => {
    const t = tabsFor(pay102Assessed()).whatChanged;
    expect(Object.keys(t.comparisons).sort()).toEqual(['1-2', '1-3', '2-3']);
    expect(t.comparisons['1-2']!.changes[0]).toMatchObject({
      before: 'Maximum transaction amount is ₹2,00,000.',
      after: 'Maximum transaction amount is ₹1,00,000.',
    });
  });

  it('What changed: with Dev stale on v1 and QA stale on v2, starts at the latest one (v2)', () => {
    const r = pay102Assessed();
    const qa = r.evidence.find((e) => e.state === 'stale')!;
    const dev = { ...qa, id: 'dev-v1', kind: 'dev-start' as const, version: 1 };
    const t = tabsFor({ ...r, evidence: [dev, ...r.evidence] }).whatChanged;
    expect([t.from, t.to]).toEqual([2, 3]);
  });

  it('What changed: with no sign-off, compares the previous version → now', () => {
    const t = tabsFor(pay102NotApproved()).whatChanged;
    expect([t.from, t.to]).toEqual([2, 3]);
  });

  it('What changed: a useful empty state for a story with one version', () => {
    const t = tabsFor(pay118Current()).whatChanged;
    expect(t.from).toBeNull();
    expect(t.empty).toBe('Only one version so far; changes show here after the story is edited.');
  });

  it('What changed: same text gives a note, not an empty list', () => {
    const r = pay102Assessed();
    r.versions[2] = { ...r.versions[2]!, fields: { ...r.versions[1]!.fields } };
    expect(tabsFor(r).whatChanged.comparisons['2-3']).toMatchObject({
      changes: [],
      empty: 'These two versions have the same tracked text.',
    });
  });

  it('Code: PAY-102 lists PR #41 and its files', () => {
    const t = tabsFor(pay102Assessed()).code;
    expect(t.prs).toEqual([
      {
        line: 'PR #41 PAY-102 transaction limit (open)',
        files: ['src/payment/LimitValidator.java', 'web/checkout/limit.ts'],
      },
    ]);
    expect(t.events).toEqual([]);
  });

  it('Code: events newest first, with files and the high-risk flag', () => {
    const t = tabsFor(pay118Assessed()).code;
    expect(t.events.map((c) => c.label)).toEqual([
      'merged PR #57',
      'push: Refactor limit rounding',
    ]);
    expect(t.events[1]).toMatchObject({ sha: '7a8b9c', minor: false, highRisk: true });
  });

  it('Impact: PAY-102 grouped by kind, tests first', () => {
    const groups = tabsFor(pay102Assessed()).impact;
    expect(groups.map((g) => [g.label, g.items.length])).toEqual([
      ['Tests', 3],
      ['Sub-tasks', 1],
      ['Dependent issues', 1],
      ['Confluence pages', 1],
      ['Code files', 2],
    ]);
    expect(groups[0]!.items[0]).toEqual({ action: 'Retest', name: 'PAY-110', key: 'PAY-110' });
  });

  it('Impact: likely code areas (no linked code yet) get their own labelled group', () => {
    const r = pay102Assessed();
    r.assessment!.impact = [
      { kind: 'test', key: 'PAY-110', action: 'Retest' },
      { kind: 'file', path: 'src/payments/limits/', action: 'Check' },
      { kind: 'file', path: 'src/payments/upi/', action: 'Check' },
    ];
    const groups = tabsFor(r).impact;
    expect(groups.map((g) => [g.label, g.items.length])).toEqual([
      ['Tests', 1],
      [copy.tabs.impactKind['area'], 2],
    ]);
    expect(groups[1]).toMatchObject({ kind: 'file', note: copy.tabs.likelyAreasNote });
    expect(groups[1]!.items[0]).toEqual({ action: 'Check', name: 'src/payments/limits/' });
    expect(JSON.stringify(groups)).not.toMatch(BANNED);
  });

  it('Echoes and Risk: PAY-102', () => {
    const t = tabsFor(pay102Assessed());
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

  it('History: PAY-102 shows the reason for v3', () => {
    expect(tabsFor(pay102Assessed()).history).toEqual([
      { at: '2026-12-15T10:40:00Z', detail: 'Reason for v3: Compliance asked for a lower cap' },
    ]);
  });

  it('History: newest first, and a reason already in the log is not repeated', () => {
    const r: IssueRecord = {
      ...pay102Assessed(),
      audit: [
        { at: '2026-12-14T00:00:00Z', type: 'evidence', detail: 'QA signed off v2' },
        { at: '2026-12-15T00:00:00Z', type: 'stale', detail: 'QA sign-off is now stale' },
        {
          at: '2026-12-15T11:00:00Z',
          type: 'version',
          detail: 'Reason for v3: Compliance asked for a lower cap',
        },
      ],
    };
    expect(tabsFor(r).history.map((h) => h.detail)).toEqual([
      'Reason for v3: Compliance asked for a lower cap',
      'QA sign-off is now stale',
      'QA signed off v2',
    ]);
  });

  it('empty tabs for a story with nothing linked', () => {
    const t = tabsFor(pay118Current());
    expect(t.echoes).toEqual([]);
    expect(t.impact).toEqual([]);
    expect(t.risk.rules).toEqual([]);
  });

  it('never says hash, baseline or evidence', () => {
    for (const r of [pay102Assessed(), pay118Assessed(), pay102NotApproved()]) {
      const t = tabsFor(r);
      const text = JSON.stringify([
        t.whatChanged.versions,
        Object.values(t.whatChanged.comparisons).map((c) => [
          c.title,
          c.empty,
          c.changes.map((x) => [x.field, x.numbers]),
        ]),
        t.whatChanged.empty,
        t.code.prs.map((p) => p.line),
        t.impact.map((g) => g.label),
        t.history,
      ]);
      expect(text).not.toMatch(BANNED);
    }
  });
});

describe('sign-off button (T-0503)', () => {
  it('"Sign off this version" while not yet approved, with QA, Product, UAT, Dev and Design', () => {
    const r = pay102NotApproved();
    expect(signOffControl(headlineFor(r), r)).toEqual({
      label: 'Sign off this version',
      roles: [
        { value: 'qa', label: 'QA' },
        { value: 'product', label: 'Product' },
        { value: 'uat', label: 'UAT' },
        { value: 'dev-start', label: 'Dev' },
        { value: 'design-review', label: 'Design' },
      ],
      defaultRole: 'qa',
    });
  });

  it('"Re-approve current state" when a sign-off is stale, defaulting to that role', () => {
    const r = pay102Assessed();
    expect(signOffControl(headlineFor(r), r)).toMatchObject({
      label: 'Re-approve current state',
      defaultRole: 'qa',
    });
  });

  it('allows more sign-offs while every recorded sign-off is current', () => {
    const r = pay118Current();
    const control = signOffControl(headlineFor(r), r);
    expect(control).toMatchObject({ label: 'Sign off this version', defaultRole: 'qa' });
    expect(control.roles.map((role) => role.value)).toEqual([
      'qa',
      'product',
      'uat',
      'dev-start',
      'design-review',
    ]);
    expect(panelView(r).signOff).toEqual(control);
  });
});

describe('nudges (T-0805)', () => {
  it('editor: "Your edit invalidated QA\'s sign-off on v2. Notify QA?" for the person who made v3', () => {
    expect(nudgeFor(pay102Assessed(), 'po-account')).toEqual({
      kind: 'editor',
      text: "Your edit invalidated QA's sign-off on v2. Notify QA?",
      roles: ['QA'],
      action: 'Notify QA',
      version: 3,
      reason: 'Compliance asked for a lower cap',
    });
  });

  it('nobody else sees the editor nudge', () => {
    expect(nudgeFor(pay102Assessed(), 'qa-account')).toBeNull();
    expect(nudgeFor(pay102Assessed())).toBeNull();
  });

  it('committer: "Your commit 7a8b9c landed after QA approved. Ask QA to retest?"', () => {
    const r = pay118Assessed();
    r.code.events = r.code.events.map((e) => ({ ...e, author: 'dev-account' }));
    const n = nudgeFor(r, 'dev-account');
    expect(n).toMatchObject({ kind: 'committer', roles: ['QA'], action: 'Ask QA to retest' });
    expect(n?.text).toMatch(
      /^Your commit [0-9a-f]+ landed after QA approved\. Ask QA to retest\?$/,
    );
  });

  it('no committer nudge for someone who did not push after the sign-off', () => {
    const r = pay118Assessed();
    r.code.events = r.code.events.map((e) => ({ ...e, author: 'dev-account' }));
    expect(nudgeFor(r, 'someone-else')).toBeNull();
  });

  it('panelView passes the viewer through', () => {
    expect(panelView(pay102Assessed(), 0, 'po-account').nudge?.kind).toBe('editor');
  });
});

describe('next steps, rule feedback and filters (T-1001 to T-1003, T-0603, T-0904)', () => {
  const text = (v: ReturnType<typeof panelView>) =>
    JSON.stringify([v.actions, v.ruleFeedback, v.filters]);

  it('PAY-102 stale: retest tasks for the linked tests, request re-approval, not material', () => {
    const v = panelView(pay102Assessed(), 0, 'someone');
    expect(v.actions?.retest?.label).toMatch(/^Create retest tasks \(\d+\)$/);
    expect(v.actions?.retest?.tests.length).toBeGreaterThan(0);
    expect(v.actions?.reapproval).toEqual({ roles: ['QA'] });
    expect(v.actions?.dismiss).toEqual({ roles: ['QA'] });
    expect(v.actions?.undoDismissal).toBe(false);
    expect(v.actions?.undoReapproval).toBe(false);
    expect(text(v)).not.toMatch(/hash|baseline|evidence/i);
  });

  it('hides "Request re-approval" while the nudge already offers the comment', () => {
    const r = pay102Assessed();
    const editor = r.versions[r.versions.length - 1]!.by;
    expect(panelView(r, 0, editor).actions?.reapproval).toBeNull();
  });

  it('nothing to do when sign-offs are current', () => {
    expect(panelView(pay118Current(), 0, 'someone').actions).toBeNull();
  });

  it('every fired rule can get feedback from a signed-in viewer; undo lists only theirs', () => {
    const r = pay102Assessed();
    const feedback = [
      {
        id: 'f1',
        rule: 'R9',
        from: 1,
        to: 0.75,
        by: 'me',
        at: '2026-12-16T10:00:00Z',
        issueId: r.issueId,
        issueKey: r.issueKey,
      },
      {
        id: 'f2',
        rule: 'R8',
        from: 1,
        to: 0.75,
        by: 'other',
        at: '2026-12-16T10:00:00Z',
        issueId: r.issueId,
        issueKey: r.issueKey,
      },
    ];
    const v = panelView(r, 0, 'me', feedback);
    expect(v.ruleFeedback.rules).toEqual(r.assessment!.rules.map((x) => x.id));
    expect(v.ruleFeedback.undo).toEqual([
      { id: 'f1', rule: 'R9', label: 'Undo "R9 not relevant"' },
    ]);
    expect(panelView(r).ruleFeedback.rules).toEqual([]);
  });

  it('offers the two ready-made filters for the project', () => {
    expect(panelView(pay102Assessed()).filters.map((f) => f.label)).toEqual([
      'Stale approvals',
      'Code changed after QA',
    ]);
  });
});

describe('role-aware default tab (T-0806)', () => {
  it('opens on Impact for the QA who signed off, What changed for the editor', () => {
    expect(TAB_ORDER[panelView(pay102Assessed(), 0, 'qa-account').role.defaultTab]).toBe('impact');
    expect(TAB_ORDER[panelView(pay102Assessed(), 0, 'po-account').role.defaultTab]).toBe(
      'whatChanged',
    );
  });
  it('a stored choice wins over what was worked out', () => {
    const v = panelView(pay102Assessed(), 0, 'qa-account', [], { role: 'dev', tourDone: true });
    expect(TAB_ORDER[v.role.defaultTab]).toBe('code');
    expect(v.role.chosen).toBe(true);
  });
});

describe('accessibility and first-run tour (T-0807)', () => {
  it('every headline tone has an icon and a word, not only a colour', () => {
    for (const tone of ['green', 'amber', 'red', 'grey'] as const) {
      expect(STATUS_MARK[tone].glyph).toMatch(/^status-/);
      expect(STATUS_MARK[tone].word.length).toBeGreaterThan(0);
    }
    expect(panelView(pay102Assessed()).mark).toEqual(STATUS_MARK.red);
  });
  it('shows the tour until the viewer finishes it; never without a viewer', () => {
    expect(tourFor('me', false)?.steps).toHaveLength(4);
    expect(tourFor('me', true)).toBeNull();
    expect(tourFor(undefined, false)).toBeNull();
    expect(panelView(pay102Assessed(), 0, 'me').tour).not.toBeNull();
    expect(panelView(pay102Assessed(), 0, 'me', [], { tourDone: true }).tour).toBeNull();
  });
  it('tour, view and status text never say hash, baseline or evidence', () => {
    const text = [
      ...copy.tour.steps.flatMap((s) => [s.title, s.body]),
      ...Object.values(copy.status),
      copy.role.noteNone,
      copy.role.noteInferred('QA', 'Impact', copy.role.because['sign-off']),
      copy.draftTests.hint,
      copy.draftTests.prompt('PAY-102'),
      copy.hierarchy.audit(['QA'], 'PAY-1', 3),
    ].join(' ');
    expect(text).not.toMatch(BANNED);
  });
  it('an amber (possibly stale) sign-off is marked "check" on the timeline', () => {
    const r = pay118Current();
    r.evidence = r.evidence.map((e) =>
      e.state === 'superseded' ? e : { ...e, state: 'possibly-stale', staleCause: 'requirement' },
    );
    const live = timelineInput(r).signOffs.filter((s) => s.check);
    expect(live.length).toBeGreaterThan(0);
    expect(headlineFor(r)).toMatchObject({ tone: 'amber', state: 'stale' });
  });
});

describe('Draft test updates (T-1004)', () => {
  it('offers the ChangeGuard agent a prepared request once the story changed', () => {
    const r = pay102Assessed();
    expect(draftTestsFor(r, tabsFor(r))).toEqual({
      label: 'Draft test updates',
      hint: copy.draftTests.hint,
      prompt: copy.draftTests.prompt('PAY-102'),
      agentKey: 'changeguard-agent',
      agentName: 'ChangeGuard',
    });
    expect(ROVO_AGENT.key.length).toBeLessThanOrEqual(30);
  });
  it('is not offered while the story has only one version', () => {
    const r = pay118Assessed();
    expect(draftTestsFor(r, tabsFor(r))).toBeNull();
  });
});

describe('teamsView (T-1501)', () => {
  it('lists teams to notify, and hides when the graph named none', async () => {
    const { teamsView } = await import('./view-model');
    expect(teamsView([])).toBeNull();
    expect(teamsView([{ id: 't', name: 'Checkout', items: ['PAY-102', 'CHK-7'] }])).toEqual({
      title: 'Teams to tell',
      lines: [{ text: 'Notify the Checkout team: PAY-102 and CHK-7' }],
    });
  });
});
