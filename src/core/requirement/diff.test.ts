import { describe, expect, it } from 'vitest';
import { diffVersions, lineDiff, tokens, wordDiff } from './diff';
import { PAY_102 } from '../../../test/fixtures/pay-102';

describe('tokens', () => {
  it('keeps grouped and decimal numbers as one token and splits symbols and spaces', () => {
    expect(tokens('is ₹1,00,000.')).toEqual(['is', ' ', '₹', '1,00,000', '.']);
    expect(tokens('rate 2.5%')).toEqual(['rate', ' ', '2.5', '%']);
  });
});

describe('wordDiff', () => {
  it('produces struck and added spans for the PAY-102 v2 → v3 description', () => {
    expect(wordDiff(PAY_102.descriptionV2, PAY_102.descriptionV3)).toEqual([
      { op: 'same', text: 'Maximum transaction amount is ₹' },
      { op: 'removed', text: '1,00,000' },
      { op: 'added', text: '50,000' },
      { op: 'same', text: '.' },
      { op: 'added', text: ' Premium customers are exempt.' },
    ]);
  });

  it('returns one same span for equal text and handles empty sides', () => {
    expect(wordDiff('a b', 'a b')).toEqual([{ op: 'same', text: 'a b' }]);
    expect(wordDiff('', 'new')).toEqual([{ op: 'added', text: 'new' }]);
    expect(wordDiff('old', '')).toEqual([{ op: 'removed', text: 'old' }]);
    expect(wordDiff('', '')).toEqual([]);
  });

  it('puts the removed span before the added span for a replaced word', () => {
    expect(wordDiff('teams should test', 'teams must test')).toEqual([
      { op: 'same', text: 'teams ' },
      { op: 'removed', text: 'should' },
      { op: 'added', text: 'must' },
      { op: 'same', text: ' test' },
    ]);
  });
});

describe('lineDiff', () => {
  it('keeps unchanged lines, and pairs a removed and an added line as changed with a word diff', () => {
    const out = lineDiff('Intro\nLimit is 100000\nOutro', 'Intro\nLimit is 50000\nOutro');
    expect(out.map((l) => l.op)).toEqual(['same', 'changed', 'same']);
    expect(out[1]).toEqual({
      op: 'changed',
      before: 'Limit is 100000',
      after: 'Limit is 50000',
      spans: [
        { op: 'same', text: 'Limit is ' },
        { op: 'removed', text: '100000' },
        { op: 'added', text: '50000' },
      ],
    });
  });

  it('reports inserted and deleted lines', () => {
    const out = lineDiff('a\nb', 'a\nnew\nb');
    expect(out).toEqual([
      { op: 'same', before: 'a', after: 'a' },
      { op: 'added', after: 'new' },
      { op: 'same', before: 'b', after: 'b' },
    ]);
    expect(lineDiff('a\nb', 'a')).toEqual([
      { op: 'same', before: 'a', after: 'a' },
      { op: 'removed', before: 'b' },
    ]);
  });

  it('pairs runs in order and leaves the extra lines as added', () => {
    const out = lineDiff('x1\nkeep', 'y1\ny2\nkeep');
    expect(out.map((l) => l.op)).toEqual(['changed', 'added', 'same']);
  });

  it('treats empty text as no lines', () => {
    expect(lineDiff('', '')).toEqual([]);
    expect(lineDiff('', 'a')).toEqual([{ op: 'added', after: 'a' }]);
  });
});

describe('diffVersions', () => {
  it('diffs each changed text field and skips unchanged ones', () => {
    const out = diffVersions(
      { fields: { summary: 'Limit', description: PAY_102.descriptionV2 } },
      { fields: { summary: 'Limit', description: PAY_102.descriptionV3 } },
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      field: 'description',
      kind: 'changed',
      before: PAY_102.descriptionV2,
      after: PAY_102.descriptionV3,
    });
    expect(out[0]!.lines[0]!.op).toBe('changed');
  });

  it('marks a field added or removed when one side is empty', () => {
    expect(diffVersions({ fields: {} }, { fields: { description: 'x' } })[0]!.kind).toBe('added');
    expect(
      diffVersions({ fields: { description: 'x' } }, { fields: { description: '' } })[0]!.kind,
    ).toBe('removed');
  });

  it('diffs list fields item by item', () => {
    const out = diffVersions(
      { fields: { components: ['API', 'Limits'] } },
      { fields: { components: ['Limits', 'Web'] } },
    );
    expect(out[0]).toMatchObject({
      field: 'components',
      kind: 'changed',
      before: 'API\nLimits',
      after: 'Limits\nWeb',
    });
    expect(out[0]!.lines.map((l) => l.op)).toEqual(['removed', 'same', 'added']);
  });

  it('diffs acceptance criteria per item when both versions have items', () => {
    const before = {
      fields: { acceptanceCriteria: '- Block above limit\n- Show limit' },
      acItems: [
        { id: 'AC-1', text: 'Block above limit' },
        { id: 'AC-2', text: 'Show limit' },
      ],
    };
    const after = {
      fields: { acceptanceCriteria: '- Block above the limit\n- Premium exempt' },
      acItems: [
        { id: 'AC-1', text: 'Block above the limit' },
        { id: 'AC-3', text: 'Premium exempt' },
      ],
    };
    expect(diffVersions(before, after).map((d) => [d.field, d.acId, d.kind])).toEqual([
      ['acceptanceCriteria', 'AC-1', 'changed'],
      ['acceptanceCriteria', 'AC-3', 'added'],
      ['acceptanceCriteria', 'AC-2', 'removed'],
    ]);
  });

  it('falls back to a whole-field diff when either side is prose', () => {
    const out = diffVersions(
      { fields: { acceptanceCriteria: 'Free text.' } },
      { fields: { acceptanceCriteria: '- Item' }, acItems: [{ id: 'AC-1', text: 'Item' }] },
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ field: 'acceptanceCriteria', kind: 'changed' });
    expect(out[0]!.acId).toBeUndefined();
  });
});
