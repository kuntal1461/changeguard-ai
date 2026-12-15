import { describe, expect, it } from 'vitest';
import { words, wordSimilarity } from './similarity';

describe('words', () => {
  it('lower-cases and splits on anything that is not a letter or digit', () => {
    expect(words('Transfers ABOVE ₹1,00,000 — blocked!')).toEqual([
      'transfers',
      'above',
      '1',
      '00',
      '000',
      'blocked',
    ]);
  });
  it('keeps non-Latin letters', () => {
    expect(words('सीमा लागू')).toEqual(['सीमा', 'लागू']);
  });
});

describe('wordSimilarity', () => {
  it('is 1 for identical text and for two empty texts', () => {
    expect(wordSimilarity('a b c', 'A  b c')).toBe(1);
    expect(wordSimilarity('', '')).toBe(1);
  });
  it('is 0 when nothing is shared or one side is empty', () => {
    expect(wordSimilarity('alpha', 'beta')).toBe(0);
    expect(wordSimilarity('alpha', '')).toBe(0);
  });
  it('counts repeated words as a multiset (Dice coefficient)', () => {
    // a a b vs a b b → common = {a:1, b:1} = 2 → 2*2/6
    expect(wordSimilarity('a a b', 'a b b')).toBeCloseTo(4 / 6);
  });
  it('ignores word order', () => {
    expect(wordSimilarity('limit is shown', 'shown is limit')).toBe(1);
  });
});
