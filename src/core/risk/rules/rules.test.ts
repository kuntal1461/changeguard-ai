import { describe, expect, it } from 'vitest';
import type { RiskContext, RequirementChange } from '../context';
import type { CodeDrift } from '../../code/code-drift';
import type { Evidence } from '../../types';
import { RULE_REGISTRY } from './index';

const rule = (id: string) => RULE_REGISTRY.find((r) => r.id === id)!;

const ev = (kind: Evidence['kind'], extra: Partial<Evidence> = {}): Evidence => ({
  id: `e-${kind}`,
  kind,
  by: `${kind}-account`,
  at: '2026-12-14T16:05:00Z',
  version: 2,
  codeBaseline: { shas: ['a1b2c3'], prs: [{ id: 41, headSha: 'a1b2c3' }] },
  source: 'status',
  state: 'valid',
  ...extra,
});
const staleReq = (kind: Evidence['kind']) =>
  ev(kind, { state: 'stale', staleCause: 'requirement', staleSince: { version: 3 } });
const staleCode = (kind: Evidence['kind']) =>
  ev(kind, {
    state: 'stale',
    staleCause: 'code',
    staleSince: { sha: '7a8b9c' },
    codeBaseline: { shas: [], prs: [{ id: 57, headSha: 'd4e5f6' }] },
  });

const change = (
  field: RequirementChange['diff']['field'],
  before: string,
  after: string,
  extra: Partial<RequirementChange['diff']> = {},
): RequirementChange => ({
  diff: { field, class: 'material', ...extra },
  before,
  after,
});

const drift = (over: Partial<CodeDrift> = {}): CodeDrift => ({
  stale: true,
  first: { sha: '7a8b9c', at: '2026-12-15T09:20:00Z' },
  material: [],
  minor: [],
  shas: ['7a8b9c'],
  files: ['src/payment/Rounding.java', 'src/payment/LimitValidator.java'],
  unknownFiles: false,
  highRiskFiles: ['src/payment/Rounding.java'],
  ...over,
});

const base = (over: Partial<RiskContext> = {}): RiskContext => ({
  currentVersion: 3,
  status: 'In Progress',
  lateStageStatuses: ['in qa', 'qa approved', 'ready for release', 'done'],
  fixVersions: [],
  evidence: [],
  requirementChanges: [],
  scopeGrowthRatio: 0.3,
  scopeGrowthMinWords: 15,
  linkedTests: [],
  echoes: [],
  codeDrift: [],
  highRiskPaths: ['src/payment/**'],
  mergedOnOlderVersion: [],
  ...over,
});

describe('every rule fires and stays quiet', () => {
  it('R1 fires for stale QA evidence (requirement cause, with the name)', () => {
    const ctx = base({ evidence: [staleReq('qa')], names: { 'qa-account': 'the QA lead' } });
    expect(rule('R1').evaluate(ctx)?.reason).toBe(
      'QA approval by the QA lead covers v2; v3 changed the requirement',
    );
  });
  it('R1 fires for stale QA evidence (code cause)', () => {
    expect(rule('R1').evaluate(base({ evidence: [staleCode('qa')] }))?.reason).toBe(
      'QA approval covers code d4e5f6; commit 7a8b9c landed after it',
    );
  });
  it('R1 is quiet for valid, superseded or amber QA evidence', () => {
    const amber = ev('qa', { state: 'possibly-stale', staleCause: 'design' });
    expect(
      rule('R1').evaluate(base({ evidence: [ev('qa'), ev('qa', { state: 'superseded' }), amber] })),
    ).toBeNull();
  });

  it('R2 fires for stale product evidence and is quiet for stale QA evidence', () => {
    expect(rule('R2').evaluate(base({ evidence: [staleReq('product')] }))?.reason).toMatch(
      /^Product approval covers v2/,
    );
    expect(rule('R2').evaluate(base({ evidence: [staleReq('qa')] }))).toBeNull();
  });

  it('R3 fires for stale tech (PR) or UAT evidence and is quiet otherwise', () => {
    expect(rule('R3').evaluate(base({ evidence: [staleReq('uat'), staleReq('pr')] }))?.reason).toBe(
      'UAT approval covers v2; v3 changed the requirement; Tech approval covers v2; v3 changed the requirement',
    );
    expect(rule('R3').evaluate(base({ evidence: [staleReq('dev-start')] }))).toBeNull();
  });

  it('R4 names the subject and both numbers as written', () => {
    const ctx = base({
      requirementChanges: [
        change(
          'description',
          'Maximum transaction amount is ₹1,00,000.',
          'Maximum transaction amount is ₹50,000. Premium customers are exempt.',
          {
            numbers: ['100000 → 50000'],
          },
        ),
      ],
    });
    expect(rule('R4').evaluate(ctx)?.reason).toBe(
      'Maximum transaction amount changed from 1,00,000 to 50,000',
    );
  });
  it('R4 words added and removed numbers', () => {
    const added = base({
      requirementChanges: [
        change('description', 'Retry the call.', 'Retry the call 3 times.', { numbers: ['+3'] }),
      ],
    });
    expect(rule('R4').evaluate(added)?.reason).toBe('New number 3 added');
    const removed = base({
      requirementChanges: [change('description', 'Wait 10 s.', 'Wait.', { numbers: ['-10 s'] })],
    });
    expect(rule('R4').evaluate(removed)?.reason).toBe('Number 10 removed');
  });
  it('R4 is quiet without number changes or for editorial changes', () => {
    expect(
      rule('R4').evaluate(base({ requirementChanges: [change('description', 'a', 'b')] })),
    ).toBeNull();
    expect(
      rule('R4').evaluate(
        base({
          requirementChanges: [
            change('description', '1', '2', { class: 'editorial', numbers: ['1 → 2'] }),
          ],
        }),
      ),
    ).toBeNull();
  });

  it('R5 quotes the sentence with the new exception', () => {
    const ctx = base({
      requirementChanges: [
        change(
          'description',
          'Maximum is ₹1,00,000.',
          'Maximum is ₹50,000. Premium customers are exempt.',
          { conditions: ['+exempt'] },
        ),
      ],
    });
    expect(rule('R5').evaluate(ctx)?.reason).toBe(
      'New exception added: premium customers are exempt',
    );
  });
  it('R5 words a removed condition', () => {
    const ctx = base({
      requirementChanges: [
        change('description', 'Only admins export.', 'Admins export.', { conditions: ['-only'] }),
      ],
    });
    expect(rule('R5').evaluate(ctx)?.reason).toBe('Condition removed: only admins export');
  });
  it('R5 is quiet without condition changes', () => {
    expect(
      rule('R5').evaluate(base({ requirementChanges: [change('description', 'a', 'b')] })),
    ).toBeNull();
  });

  it('R6 lists changed, added and removed AC items', () => {
    const ctx = base({
      requirementChanges: [
        change('acceptanceCriteria', 'x', 'y', { acId: 'AC-2', class: 'editorial' }),
        change('acceptanceCriteria', '', 'new', { acId: 'AC-4' }),
        change('acceptanceCriteria', 'old', '', { acId: 'AC-3' }),
      ],
    });
    expect(rule('R6').evaluate(ctx)?.reason).toBe(
      'Acceptance criteria changed: AC-2 changed, AC-4 added and AC-3 removed',
    );
  });
  it('R6 is quiet for cosmetic AC edits and other fields', () => {
    const ctx = base({
      requirementChanges: [
        change('acceptanceCriteria', 'x', 'X', { acId: 'AC-1', class: 'cosmetic' }),
        change('description', 'a', 'b'),
      ],
    });
    expect(rule('R6').evaluate(ctx)).toBeNull();
  });

  it('R7 counts linked tests', () => {
    const ctx = base({ linkedTests: [{ key: 'PAY-110' }, { key: 'PAY-111' }, { key: 'PAY-112' }] });
    expect(rule('R7').evaluate(ctx)).toEqual({
      reason: '3 linked tests (PAY-110, PAY-111, PAY-112)',
      count: 3,
    });
  });
  it('R7 counts only tests covering changed AC items when tests name AC ids', () => {
    const ctx = base({
      requirementChanges: [change('acceptanceCriteria', 'a', 'b', { acId: 'AC-2' })],
      linkedTests: [
        { key: 'PAY-110', covers: ['AC-1'] },
        { key: 'PAY-111', covers: ['AC-2'] },
        { key: 'PAY-112' },
      ],
    });
    expect(rule('R7').evaluate(ctx)).toEqual({
      reason: '2 linked tests (PAY-111, PAY-112)',
      count: 2,
    });
  });
  it('R7 is quiet without linked tests', () => {
    expect(rule('R7').evaluate(base())).toBeNull();
  });

  it('R8 fires for a late-stage status and is quiet otherwise', () => {
    expect(rule('R8').evaluate(base({ status: 'QA Approved' }))?.reason).toBe(
      'Issue is in QA Approved',
    );
    expect(rule('R8').evaluate(base({ status: 'In Progress' }))).toBeNull();
  });

  it('R9 fires for unreleased fix versions and is quiet when all are released', () => {
    expect(
      rule('R9').evaluate(base({ fixVersions: [{ name: '2.4', released: false }] }))?.reason,
    ).toBe('Fix version 2.4 is unreleased');
    expect(
      rule('R9').evaluate(
        base({
          fixVersions: [
            { name: '2.4', released: false },
            { name: '2.5', released: false },
          ],
        }),
      )?.reason,
    ).toBe('Fix versions 2.4 and 2.5 are unreleased');
    expect(
      rule('R9').evaluate(base({ fixVersions: [{ name: '2.3', released: true }] })),
    ).toBeNull();
  });

  it('R10 fires above 30% growth and is quiet at or below it', () => {
    expect(rule('R10').evaluate(base({ textWords: { before: 100, after: 145 } }))?.reason).toBe(
      'Requirement text grew by 45% (from 100 to 145 words)',
    );
    expect(rule('R10').evaluate(base({ textWords: { before: 100, after: 130 } }))).toBeNull();
    expect(rule('R10').evaluate(base({ textWords: { before: 0, after: 50 } }))).toBeNull();
    expect(rule('R10').evaluate(base({ textWords: { before: 5, after: 9 } }))).toBeNull(); // +80% but only 4 words
  });

  it('R11 names the value and every place it still appears', () => {
    const ctx = base({
      echoes: [
        { kind: 'issue', key: 'PAY-130', value: '1,00,000' },
        { kind: 'page', title: 'Payment limits spec', value: '1,00,000' },
      ],
    });
    expect(rule('R11').evaluate(ctx)).toEqual({
      reason: '"1,00,000" still appears in PAY-130 and the Payment limits spec',
      count: 2,
    });
  });
  it('R11 is quiet without echoes', () => {
    expect(rule('R11').evaluate(base())).toBeNull();
  });

  it('R12 fires when development started on an earlier version and the change is material', () => {
    const ctx = base({
      evidence: [ev('dev-start', { version: 1, state: 'superseded' })],
      requirementChanges: [change('description', 'a', 'b')],
    });
    expect(rule('R12').evaluate(ctx)?.reason).toBe(
      'Development started on v1; the developer is notified',
    );
  });
  it('R12 is quiet for editorial changes or development on the current version', () => {
    expect(
      rule('R12').evaluate(
        base({
          evidence: [ev('dev-start', { version: 1 })],
          requirementChanges: [change('description', 'a', 'b', { class: 'editorial' })],
        }),
      ),
    ).toBeNull();
    expect(
      rule('R12').evaluate(
        base({
          evidence: [ev('dev-start', { version: 3 })],
          requirementChanges: [change('description', 'a', 'b')],
        }),
      ),
    ).toBeNull();
  });

  it('R13 fires for code drift after QA sign-off with the file count', () => {
    expect(
      rule('R13').evaluate(base({ codeDrift: [{ evidence: ev('qa'), drift: drift() }] }))?.reason,
    ).toBe('Material code change after QA sign-off (2 files)');
  });
  it('R13 says when files are unknown', () => {
    const ctx = base({
      codeDrift: [{ evidence: ev('uat'), drift: drift({ files: [], unknownFiles: true }) }],
    });
    expect(rule('R13').evaluate(ctx)?.reason).toBe(
      'Material code change after UAT sign-off (files unknown)',
    );
  });
  it('R13 is quiet without material code drift', () => {
    expect(
      rule('R13').evaluate(
        base({ codeDrift: [{ evidence: ev('qa'), drift: drift({ stale: false }) }] }),
      ),
    ).toBeNull();
  });

  it('R14 names the high-risk path', () => {
    expect(
      rule('R14').evaluate(base({ codeDrift: [{ evidence: ev('qa'), drift: drift() }] }))?.reason,
    ).toBe('Touches high-risk path src/payment/');
  });
  it('R14 is quiet when no high-risk file was touched', () => {
    expect(
      rule('R14').evaluate(
        base({ codeDrift: [{ evidence: ev('qa'), drift: drift({ highRiskFiles: [] }) }] }),
      ),
    ).toBeNull();
  });

  it('R15 fires for a PR merged on an older version and is quiet otherwise', () => {
    expect(
      rule('R15').evaluate(base({ mergedOnOlderVersion: [{ pr: 41, version: 2 }] }))?.reason,
    ).toBe('PR #41 was merged while the requirement was at v2; it is now v3');
    expect(rule('R15').evaluate(base())).toBeNull();
  });

  it('R16 passes the design drift reason through and is quiet otherwise', () => {
    expect(
      rule('R16').evaluate(base({ designDrift: { reason: 'The design page changed after QA' } }))
        ?.reason,
    ).toBe('The design page changed after QA');
    expect(rule('R16').evaluate(base())).toBeNull();
  });

  it('R17 lists deployed commits QA did not cover and is quiet otherwise', () => {
    expect(rule('R17').evaluate(base({ deploymentDrift: { shas: ['7a8b9c'] } }))?.reason).toBe(
      'Deployed code includes 1 commit not covered by the QA sign-off (7a8b9c)',
    );
    expect(rule('R17').evaluate(base({ deploymentDrift: { shas: [] } }))).toBeNull();
  });

  it('registers R1–R17 once each', () => {
    expect(RULE_REGISTRY.map((r) => r.id)).toEqual(
      Array.from({ length: 17 }, (_, i) => `R${i + 1}`),
    );
  });
});
