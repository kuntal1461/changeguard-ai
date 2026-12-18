import { describe, expect, it } from 'vitest';
import type { RequirementChange } from '../risk/context';
import type { Echo, FieldDiff } from '../types';
import {
  conditionPhrases,
  ECHO_CAP,
  echoChanges,
  echoSignature,
  echoValues,
  keepCurrentEchoes,
  matchedLine,
  mergeEchoes,
  numberForms,
} from './echo-values';
import { PAY_102 } from '../../../test/fixtures/pay-102';

const change = (diff: Partial<FieldDiff>, before = '', after = ''): RequirementChange => ({
  diff: { field: 'description', class: 'material', ...diff },
  before,
  after,
});

describe('numberForms', () => {
  it('gives the written, ungrouped, Western and Indian forms of a grouped number', () => {
    expect(numberForms('1,00,000')).toEqual(['1,00,000', '100000', '100,000']);
    expect(numberForms('100,000')).toEqual(['100,000', '100000', '1,00,000']);
    expect(numberForms('100000')).toEqual(['100000', '100,000', '1,00,000']);
  });

  it('keeps short numbers and decimals as they are, plus the ungrouped form', () => {
    expect(numberForms('500')).toEqual(['500']);
    expect(numberForms('2,500.50')).toEqual(['2,500.50', '2500.50']);
    expect(numberForms('1500')).toEqual(['1500', '1,500']);
  });
});

describe('conditionPhrases', () => {
  it('takes the removed condition word and up to three words after it', () => {
    expect(
      conditionPhrases(
        'Refunds are allowed except on public holidays. Applies to UPI.',
        'Refunds are allowed. Applies to UPI.',
        ['except'],
      ),
    ).toEqual(['except on public holidays']);
  });

  it('skips phrases still in the new text, single words and "not"', () => {
    expect(
      conditionPhrases('Users must not pay unless verified.', 'Users must pay unless verified.', [
        'not',
        'unless',
      ]),
    ).toEqual([]);
    expect(conditionPhrases('Pay only.', 'Pay.', ['only'])).toEqual([]);
  });
});

describe('echoValues', () => {
  it('gives PAY-102 the old limit in all its forms, and nothing for the added condition', () => {
    const values = echoValues([
      change(
        { numbers: ['100000 → 50000'], conditions: ['+exempt'], removedValues: ['1,00,000'] },
        PAY_102.descriptionV2,
        PAY_102.descriptionV3,
      ),
    ]);
    expect(values).toEqual([
      { kind: 'number', value: '1,00,000', forms: ['1,00,000', '100000', '100,000'] },
    ]);
  });

  it('skips small numbers, non-material changes and duplicates; adds removed phrases', () => {
    const values = echoValues([
      change({ removedValues: ['30', '2,000'] }, 'Limit 30 or 2,000.', 'Limit 50.'),
      change({ class: 'editorial', removedValues: ['9999'] }, 'x 9999', 'y'),
      change({ removedValues: ['2000'] }, 'Up to 2000.', 'Up to 50.'),
      change(
        { conditions: ['-unless'] },
        'Block the payment unless the customer is premium.',
        'Block the payment.',
      ),
    ]);
    expect(values.map((v) => v.value)).toEqual(['2,000', 'unless the customer is']);
    expect(values[1]).toEqual({
      kind: 'phrase',
      value: 'unless the customer is',
      forms: ['unless the customer is'],
    });
  });

  it('caps the number of values searched', () => {
    const many = ['1001', '1002', '1003', '1004', '1005', '1006', '1007'];
    expect(echoValues([change({ removedValues: many })])).toHaveLength(5);
  });
});

describe('echoChanges', () => {
  const explained = [change({ removedValues: ['1,00,000'] })];
  const latest = {
    v: 2,
    hash: 'h',
    capturedAt: '2026-12-15T10:00:00Z',
    by: 'po',
    coalescedSaves: 1,
    diffFromPrevious: [
      { field: 'description' as const, class: 'material' as const, removedValues: ['2,000'] },
    ],
  };

  it('uses what the engine explains while a sign-off is live, even when that is nothing', () => {
    expect(echoChanges(explained, latest, true)).toEqual(explained);
    expect(echoChanges([], latest, true)).toEqual([]);
  });

  it("falls back to the latest version's stored diff when nobody signed off", () => {
    expect(echoChanges([], latest, false)).toEqual([
      { diff: latest.diffFromPrevious[0], before: '', after: '' },
    ]);
    expect(echoChanges([], undefined, false)).toEqual([]);
  });
});

describe('echoValues order', () => {
  it('searches the net change (numbers, then phrases) before in-between step values', () => {
    const values = echoValues([
      change({ removedValues: ['5,000'] }),
      change(
        { removedValues: ['1,00,000'], conditions: ['-unless'] },
        'Max ₹1,00,000 unless the customer is premium.',
        'Max ₹50,000.',
      ),
    ]);
    expect(values.map((v) => v.value)).toEqual(['1,00,000', 'unless the customer is', '5,000']);
  });
});

describe('echoChanges with the steps in between', () => {
  const version = (v: number, removed: string[], description: string) => ({
    v,
    hash: `h${v}`,
    capturedAt: '2026-12-15T10:00:00Z',
    by: 'po',
    coalescedSaves: 1,
    fields: { description },
    diffFromPrevious: [
      { field: 'description' as const, class: 'material' as const, removedValues: removed },
    ],
  });

  it('keeps a value removed on a middle step that the story no longer holds', () => {
    // Dev signed v1 (no amount); v2 added ₹1,00,000, v3 lowered it to ₹50,000, v5 says ₹42,000.
    const steps = [
      version(2, [], 'Maximum is ₹1,00,000.'),
      version(3, ['1,00,000'], 'Maximum is ₹50,000.'),
      version(4, ['50,000'], 'Maximum is ₹40,000.'),
      version(5, ['40,000'], 'Maximum is ₹42,000.'),
    ];
    // QA signed v2 (₹1,00,000); ₹50,000 and ₹40,000 were drafts nobody approved.
    const values = echoValues(echoChanges([], steps[3], true, steps, [steps[0]!]));
    expect(values.map((v) => v.value)).toEqual(['1,00,000']);
  });

  it('drops a value that came back in the current story', () => {
    const steps = [
      version(2, ['1,00,000'], 'Max ₹50,000.'),
      version(3, ['50,000'], 'Max ₹1,00,000.'),
    ];
    const values = echoValues(echoChanges([], steps[1], true, steps, steps));
    expect(values.map((v) => v.value)).toEqual(['50,000']);
  });
});

describe('echoSignature', () => {
  it('is stable for the same version and values, and changes with either', () => {
    const v = echoValues([change({ removedValues: ['1,00,000'] })]);
    expect(echoSignature(3, v)).toBe('v3:1,00,000');
    expect(echoSignature(4, v)).not.toBe(echoSignature(3, v));
    expect(echoSignature(3, [])).toBe('v3:');
  });
});

describe('matchedLine', () => {
  const [limit] = echoValues([change({ removedValues: ['1,00,000'] })]);

  it('finds the line with the value in any number form, as a whole number', () => {
    expect(matchedLine('Checkout\nShow an error above ₹1,00,000.\nDone', limit!)).toBe(
      'Show an error above ₹1,00,000.',
    );
    expect(matchedLine('Limit: 100000 per day', limit!)).toBe('Limit: 100000 per day');
    expect(matchedLine('Limit: INR 100,000', limit!)).toBe('Limit: INR 100,000');
  });

  it('does not match a longer number or a different value', () => {
    expect(matchedLine('Limit 1000000', limit!)).toBeUndefined();
    expect(matchedLine('Limit ₹50,000', limit!)).toBeUndefined();
    expect(matchedLine('', limit!)).toBeUndefined();
  });

  it('matches phrases case-insensitively on word boundaries and shortens long lines', () => {
    const phrase = {
      kind: 'phrase' as const,
      value: 'except on holidays',
      forms: ['except on holidays'],
    };
    expect(matchedLine('Refunds work Except  on holidays.', phrase)).toBe(
      'Refunds work Except  on holidays.',
    );
    expect(matchedLine('except on holidayss', phrase)).toBeUndefined();
    const long = `${'x '.repeat(200)}except on holidays${' y'.repeat(200)}`;
    const line = matchedLine(long, phrase)!;
    expect(line.length).toBeLessThanOrEqual(201);
    expect(line).toContain('except on holidays');
  });
});

describe('mergeEchoes', () => {
  it('de-duplicates by issue or page and caps at 10', () => {
    const issues: Echo[] = Array.from({ length: 12 }, (_, i) => ({
      kind: 'issue',
      key: `PAY-${200 + i}`,
      value: '1,00,000',
    }));
    const merged = mergeEchoes([
      { kind: 'issue', key: 'PAY-200', value: '100000' },
      ...issues,
      { kind: 'page', pageId: '9001', title: 'Spec', value: '1,00,000' },
    ]);
    expect(merged).toHaveLength(ECHO_CAP);
    expect(merged[0]).toEqual({ kind: 'issue', key: 'PAY-200', value: '100000' });
  });
});

describe('keepCurrentEchoes', () => {
  it('keeps echoes of values that are still removed and drops the rest', () => {
    const values = echoValues([change({ removedValues: ['1,00,000'] })]);
    const echoes: Echo[] = [
      { kind: 'issue', key: 'PAY-130', value: '1,00,000' },
      { kind: 'issue', key: 'PAY-131', value: '100000' },
      { kind: 'issue', key: 'PAY-132', value: '75,000' },
    ];
    expect(keepCurrentEchoes(echoes, values).map((e) => e.key)).toEqual(['PAY-130', 'PAY-131']);
    expect(keepCurrentEchoes(echoes, [])).toEqual([]);
  });
});
