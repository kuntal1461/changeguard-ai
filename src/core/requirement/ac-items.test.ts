import { describe, expect, it } from 'vitest';
import { assignAcIds, buildAcItems, splitAcItems } from './ac-items';
import type { AcItem } from '../types';

const T = 0.6;

describe('splitAcItems', () => {
  it('splits a bullet list into one item per top-level item', () => {
    expect(splitAcItems('- one\n- two\n- three')).toEqual(['one', 'two', 'three']);
  });

  it('splits an ordered list and keeps nested lines with their parent item', () => {
    expect(splitAcItems('1. parent\n  - child a\n  - child b\n2. next')).toEqual([
      'parent\n- child a\n- child b',
      'next',
    ]);
  });

  it('drops a heading line before the first list item', () => {
    expect(splitAcItems('Acceptance criteria:\n- one\n- two')).toEqual(['one', 'two']);
  });

  it('splits Given/When/Then blocks, one per Given or Scenario', () => {
    const text = [
      'Scenario: block above limit',
      'Given a standard customer',
      'When they transfer 60000',
      'Then the transfer is blocked',
      'Given a premium customer',
      'When they transfer 60000',
      'And the exemption is on',
      'Then the transfer succeeds',
    ].join('\n');
    expect(splitAcItems(text)).toEqual([
      'Scenario: block above limit\nGiven a standard customer\nWhen they transfer 60000\nThen the transfer is blocked',
      'Given a premium customer\nWhen they transfer 60000\nAnd the exemption is on\nThen the transfer succeeds',
    ]);
  });

  it('returns null for free prose (whole-field diff fallback)', () => {
    expect(splitAcItems('The limit must be enforced.\nUsers see a clear message.')).toBeNull();
  });

  it('returns an empty list for empty text', () => {
    expect(splitAcItems('')).toEqual([]);
  });
});

describe('assignAcIds', () => {
  const previous: AcItem[] = [
    { id: 'AC-1', text: 'Transfers above the daily limit are blocked' },
    { id: 'AC-2', text: 'The daily limit is shown on the transfer screen' },
    { id: 'AC-3', text: 'An audit entry is written for each blocked transfer' },
  ];

  it('numbers items AC-1, AC-2 … when there is no previous version', () => {
    expect(assignAcIds(['a', 'b'], undefined, T)).toEqual([
      { id: 'AC-1', text: 'a' },
      { id: 'AC-2', text: 'b' },
    ]);
  });

  it('keeps "AC-2" when AC-2 is reworded', () => {
    const next = assignAcIds(
      [
        previous[0]!.text,
        'The daily limit is clearly shown on the transfer review screen',
        previous[2]!.text,
      ],
      previous,
      T,
    );
    expect(next.map((i) => i.id)).toEqual(['AC-1', 'AC-2', 'AC-3']);
  });

  it('gives an inserted item a new id and keeps the others', () => {
    const next = assignAcIds(
      [
        previous[0]!.text,
        'Premium customers are exempt from the limit',
        previous[1]!.text,
        previous[2]!.text,
      ],
      previous,
      T,
    );
    expect(next.map((i) => i.id)).toEqual(['AC-1', 'AC-4', 'AC-2', 'AC-3']);
  });

  it('never reuses the id of a removed item', () => {
    const next = assignAcIds([previous[0]!.text, 'Something completely different'], previous, T);
    expect(next.map((i) => i.id)).toEqual(['AC-1', 'AC-4']);
  });

  it('keeps ids when items are reordered', () => {
    const next = assignAcIds([previous[2]!.text, previous[0]!.text], previous, T);
    expect(next.map((i) => i.id)).toEqual(['AC-3', 'AC-1']);
  });

  it('gives each old id to at most one new item, preferring the closest match', () => {
    const next = assignAcIds(
      [
        'Transfers above the daily limit are blocked',
        'Transfers above the daily limit are blocked today',
      ],
      [previous[0]!],
      T,
    );
    expect(next.map((i) => i.id)).toEqual(['AC-1', 'AC-2']);
  });
});

describe('buildAcItems', () => {
  it('returns items with ids for list-shaped criteria', () => {
    expect(buildAcItems('- one\n- two', undefined, T)).toEqual([
      { id: 'AC-1', text: 'one' },
      { id: 'AC-2', text: 'two' },
    ]);
  });

  it('returns undefined for prose, so the field is diffed whole', () => {
    expect(buildAcItems('Just a sentence.', undefined, T)).toBeUndefined();
  });
});
