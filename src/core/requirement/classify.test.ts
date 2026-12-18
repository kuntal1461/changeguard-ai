import { describe, expect, it } from 'vitest';
import { classifyAll, classifyChange, type ClassifyConfig } from './classify';
import { diffVersions, type TextDiff } from './diff';
import { PAY_102 } from '../../../test/fixtures/pay-102';
import type { ChangeClass, TrackedField } from '../types';

const CFG: ClassifyConfig = {
  conditionWords: [
    'if',
    'unless',
    'except',
    'exempt',
    'only',
    'not',
    'at least',
    'at most',
    'maximum',
    'minimum',
    'within',
  ],
  weakObligation: ['may', 'should'],
  strongObligation: ['must', 'shall'],
  editorialSimilarity: 0.9,
};

const change = (field: TrackedField, before: string, after: string, acId?: string): TextDiff => ({
  field,
  ...(acId ? { acId } : {}),
  kind: before === '' ? 'added' : after === '' ? 'removed' : 'changed',
  before,
  after,
  lines: [],
});

type Row = [string, TrackedField, string, string, ChangeClass, string?];
const rows: Row[] = [
  // rule 1: cosmetic
  ['typo-free case change', 'summary', 'Daily transfer limit', 'daily Transfer LIMIT', 'cosmetic'],
  ['extra spaces and punctuation', 'description', 'Limit is 50000.', 'Limit  is 50000', 'cosmetic'],
  [
    'same number written differently',
    'description',
    'Limit is ₹1,00,000',
    'Limit is ₹100000',
    'cosmetic',
  ],
  [
    'decimal point is not punctuation',
    'description',
    'Fee is 1.5%',
    'Fee is 15%',
    'material',
    'numbers',
  ],
  [
    'spelling typo fixed',
    'description',
    'Show the dialy limit on the transfer screen.',
    'Show the daily limit on the transfer screen.',
    'cosmetic',
  ],
  [
    'two typos fixed',
    'description',
    'Recieve the refund on the custmer account',
    'Receive the refund on the customer account',
    'cosmetic',
  ],
  [
    'short word swap is not a typo',
    'description',
    'The flag is true',
    'The flag is tree',
    'material',
  ],
  [
    'three changed words are not a typo fix',
    'description',
    'Recieve refnud on custmer card',
    'Receive refund on customer card',
    'material',
  ],
  [
    'a typo-like change of a condition word is not cosmetic',
    'description',
    'All fees apply except premium',
    'All fees apply exempt premium',
    'material',
    'conditions',
  ],
  // rule 2: numbers
  [
    'PAY-102 limit lowered',
    'description',
    'Maximum transaction amount is ₹1,00,000.',
    'Maximum transaction amount is ₹50,000.',
    'material',
    'numbers',
  ],
  [
    'percentage changed',
    'description',
    'Refund 10% of the fee',
    'Refund 15% of the fee',
    'material',
    'numbers',
  ],
  [
    'unit changed',
    'description',
    'Expire after 5 days',
    'Expire after 5 hours',
    'material',
    'numbers',
  ],
  ['currency changed', 'description', 'Fee is $100', 'Fee is €100', 'material', 'numbers'],
  [
    'number added',
    'description',
    'Retry the call',
    'Retry the call 3 times',
    'material',
    'numbers',
  ],
  ['lakh written out', 'description', 'Limit is 1 lakh', 'Limit is 2 lakh', 'material', 'numbers'],
  // rule 3: conditions
  [
    'exemption added',
    'description',
    'All customers pay the fee.',
    'All customers pay the fee unless premium.',
    'material',
    'conditions',
  ],
  [
    '"only" removed',
    'description',
    'Only admins can export the report',
    'Admins can export the report',
    'material',
    'conditions',
  ],
  [
    '"not" added as a contraction',
    'description',
    'Users can edit the limit',
    "Users can't edit the limit",
    'material',
    'conditions',
  ],
  [
    '"at least" phrase',
    'description',
    'Password has 8 characters',
    'Password has at least 8 characters',
    'material',
    'conditions',
  ],
  [
    '"within" removed',
    'description',
    'Refund within the window',
    'Refund the window',
    'material',
    'conditions',
  ],
  // rule 4: obligation
  [
    'should → must',
    'description',
    'The page should show the limit',
    'The page must show the limit',
    'material',
    'obligation',
  ],
  [
    'shall → may',
    'description',
    'The system shall log the transfer',
    'The system may log the transfer',
    'material',
    'obligation',
  ],
  // rule 5: structure
  ['AC item added', 'acceptanceCriteria', '', 'Premium customers see their limit', 'material'],
  ['AC item removed', 'acceptanceCriteria', 'Show a warning near the limit', '', 'material'],
  ['component changed', 'components', 'Limits', 'Limits\nWeb', 'material'],
  ['fix version changed', 'fixVersions', '2.4', '2.5', 'material'],
  // rule 6: similarity
  [
    'small reword',
    'description',
    'The transfer screen shows the daily limit for the customer account today',
    'The transfer screen shows the daily limit for the customer account now',
    'editorial',
  ],
  [
    'large rewrite',
    'description',
    'Show the limit on the transfer screen',
    'Email the customer when the limit is reached',
    'material',
  ],
  ['description added from empty', 'description', '', 'Something new', 'material'],
  // priority and labels never make evidence stale
  ['priority raised', 'priority', 'Medium', 'Highest', 'editorial'],
  ['label added', 'labels', 'payments', 'payments\nrisk', 'editorial'],
  [
    'summary reworded slightly',
    'summary',
    'Implement payment transaction limit for all customers in India',
    'Implement the payment transaction limit for all customers in India',
    'editorial',
  ],
];

describe('classifyChange (table)', () => {
  it.each(rows)('%s', (_name, field, before, after, expected, detail) => {
    const out = classifyChange(
      change(field, before, after, field === 'acceptanceCriteria' ? 'AC-9' : undefined),
      CFG,
    );
    expect(out.class).toBe(expected);
    if (detail) expect(out[detail as 'numbers' | 'conditions' | 'obligation']).toBeDefined();
  });

  it('has at least 25 cases', () => {
    expect(rows.length).toBeGreaterThanOrEqual(25);
  });
});

describe('classifyChange details', () => {
  it('a fix version added is material but is not read as a changed number', () => {
    expect(classifyChange(change('fixVersions', '', '2.4'), CFG)).toEqual({
      field: 'fixVersions',
      class: 'material',
    });
  });
  it('PAY-102: material with 100000 → 50000 and +exempt, removed value 1,00,000', () => {
    const out = classifyChange(
      change('description', PAY_102.descriptionV2, PAY_102.descriptionV3),
      CFG,
    );
    expect(out).toEqual({
      field: 'description',
      class: 'material',
      numbers: [...PAY_102.expected.numbers],
      conditions: [...PAY_102.expected.conditions],
      removedValues: ['1,00,000'],
    });
  });

  it('reports the obligation change as "should → must"', () => {
    expect(
      classifyChange(change('description', 'It should log', 'It must log'), CFG).obligation,
    ).toBe('should → must');
  });

  it('reports removed conditions with "-"', () => {
    expect(
      classifyChange(change('description', 'Only admins export', 'Admins export'), CFG).conditions,
    ).toEqual(['-only']);
  });

  it('keeps the AC id', () => {
    expect(
      classifyChange(change('acceptanceCriteria', 'a b', 'a b c d e f g', 'AC-2'), CFG).acId,
    ).toBe('AC-2');
  });

  it('a typo fix is cosmetic', () => {
    expect(
      classifyChange(change('description', 'The limit is enforced.', 'The limit is enforced'), CFG)
        .class,
    ).toBe('cosmetic');
  });
});

describe('classifyAll', () => {
  it('classifies every diff between two versions', () => {
    const diffs = diffVersions(
      { fields: { summary: 'Limit', description: PAY_102.descriptionV2, priority: 'High' } },
      { fields: { summary: 'limit', description: PAY_102.descriptionV3, priority: 'Highest' } },
    );
    expect(classifyAll(diffs, CFG).map((d) => [d.field, d.class])).toEqual([
      ['summary', 'cosmetic'],
      ['description', 'material'],
      ['priority', 'editorial'],
    ]);
  });
});
