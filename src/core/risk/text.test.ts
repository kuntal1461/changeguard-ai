import { describe, expect, it } from 'vitest';
import { joinList, plural, sentenceWith, subjectBefore } from './text';

describe('joinList', () => {
  it('joins with commas and "and"', () => {
    expect(joinList([])).toBe('');
    expect(joinList(['A'])).toBe('A');
    expect(joinList(['A', 'B'])).toBe('A and B');
    expect(joinList(['A', 'B', 'C'])).toBe('A, B and C');
  });
});

describe('plural', () => {
  it('picks one or many', () => {
    expect(plural(1, 'file')).toBe('1 file');
    expect(plural(2, 'file')).toBe('2 files');
  });
});

describe('sentenceWith', () => {
  it('finds the sentence with the word, starting lower-case and without its stop', () => {
    expect(sentenceWith('Max is ₹50,000. Premium customers are exempt.', 'exempt')).toBe(
      'premium customers are exempt',
    );
  });
  it('does not split at a decimal point', () => {
    expect(sentenceWith('Fee is 2.5% unless waived. Other.', 'unless')).toBe(
      'fee is 2.5% unless waived',
    );
  });
  it('matches phrases and whole words only', () => {
    expect(sentenceWith('Has at  least 8 chars', 'at least')).toBe('has at  least 8 chars');
    expect(sentenceWith('Notable change', 'not')).toBeUndefined();
  });
});

describe('subjectBefore', () => {
  it('takes the words before the number and drops "is" and the currency', () => {
    expect(subjectBefore('Maximum transaction amount is ₹1,00,000.', '1,00,000')).toBe(
      'Maximum transaction amount',
    );
  });
  it('starts at the sentence, not at a decimal point', () => {
    expect(subjectBefore('Intro 2.5 here. The daily cap is INR 500', '500')).toBe('The daily cap');
  });
  it('is undefined when the number starts the sentence or is missing', () => {
    expect(subjectBefore('500 is the cap', '500')).toBeUndefined();
    expect(subjectBefore('no number', '7')).toBeUndefined();
  });
});
