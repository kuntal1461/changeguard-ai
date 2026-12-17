import { describe, expect, it } from 'vitest';
import { buildImpactSet } from './impact-set';
import { PAY_102 } from '../../../test/fixtures/pay-102';

describe('buildImpactSet', () => {
  it('gives the PAY-102 impact set from the PRD, with suggested actions', () => {
    const items = buildImpactSet({
      tests: PAY_102.linkedTests.map((key) => ({ key })),
      subtasks: PAY_102.subtasks.map((key) => ({ key, title: 'Backend validation' })),
      children: [],
      dependents: PAY_102.dependents.map((key) => ({ key, title: 'Checkout UI limit message' })),
      pages: [{ pageId: '9001', title: PAY_102.confluencePages[0]! }],
      prs: [{ id: PAY_102.pr41.id, files: [...PAY_102.pr41.files] }],
      changedAcIds: [],
    });
    expect(items).toEqual([
      { kind: 'test', key: 'PAY-110', action: 'Retest' },
      { kind: 'test', key: 'PAY-111', action: 'Retest' },
      { kind: 'test', key: 'PAY-112', action: 'Retest' },
      { kind: 'subtask', key: 'PAY-103', title: 'Backend validation', action: 'Review' },
      { kind: 'dependent', key: 'PAY-104', title: 'Checkout UI limit message', action: 'Check' },
      { kind: 'page', pageId: '9001', title: 'Payment limits spec', action: 'Update' },
      { kind: 'file', path: 'src/payment/LimitValidator.java', pr: 41, action: 'Review' },
      { kind: 'file', path: 'web/checkout/limit.ts', pr: 41, action: 'Review' },
    ]);
  });

  it('puts tests that cover a changed AC item first and keeps what they cover', () => {
    const items = buildImpactSet({
      tests: [
        { key: 'T-1', covers: ['AC-1'] },
        { key: 'T-2' },
        { key: 'T-3', covers: ['AC-2', 'AC-3'] },
      ],
      changedAcIds: ['AC-3'],
    });
    expect(items.map((i) => [i.key, i.covers])).toEqual([
      ['T-3', ['AC-2', 'AC-3']],
      ['T-1', ['AC-1']],
      ['T-2', undefined],
    ]);
  });

  it('includes child issues for review and de-duplicates files across PRs and issues across groups', () => {
    const items = buildImpactSet({
      children: [{ key: 'PAY-150' }],
      dependents: [{ key: 'PAY-150' }, { key: 'PAY-151' }],
      prs: [{ id: 1, files: ['a.ts', 'b.ts'] }, { id: 2, files: ['b.ts'] }, { id: 3 }],
    });
    expect(items).toEqual([
      { kind: 'child', key: 'PAY-150', action: 'Review' },
      { kind: 'dependent', key: 'PAY-151', action: 'Check' },
      { kind: 'file', path: 'a.ts', pr: 1, action: 'Review' },
      { kind: 'file', path: 'b.ts', pr: 1, action: 'Review' },
    ]);
  });

  it('puts the files of PRs merged on an older requirement version first, for review (R15)', () => {
    const items = buildImpactSet({
      prs: [
        { id: 7, files: ['web/a.ts'] },
        { id: 9, files: ['src/limit.ts'] },
      ],
      mergedOnOlderVersion: [
        { pr: 9, version: 1 },
        { pr: 12, version: 2, files: ['src/old.ts', 'src/limit.ts'] },
      ],
    });
    expect(items).toEqual([
      { kind: 'file', path: 'src/limit.ts', pr: 9, action: 'Review' },
      { kind: 'file', path: 'src/old.ts', pr: 12, action: 'Review' },
      { kind: 'file', path: 'web/a.ts', pr: 7, action: 'Review' },
    ]);
  });

  it('is empty when nothing is linked', () => {
    expect(buildImpactSet({})).toEqual([]);
  });

  it('gives the likely code areas to check when no linked PR lists files (FR-44)', () => {
    expect(
      buildImpactSet({
        tests: [{ key: 'PAY-110' }],
        prs: [{ id: 3 }],
        likelyAreas: ['payment-service/src/payment/', 'payment-service/src/payment/'],
      }),
    ).toEqual([
      { kind: 'test', key: 'PAY-110', action: 'Retest' },
      { kind: 'file', path: 'payment-service/src/payment/', action: 'Check' },
    ]);
  });

  it('leaves the likely code areas out once a PR lists real files', () => {
    expect(
      buildImpactSet({ prs: [{ id: 1, files: ['a.ts'] }], likelyAreas: ['app/src/'] }),
    ).toEqual([{ kind: 'file', path: 'a.ts', pr: 1, action: 'Review' }]);
  });
});
