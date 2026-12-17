import { describe, expect, it } from 'vitest';
import { asWritten, extractNumbers, numberChange, writtenNumberPairs } from './numbers';

const values = (text: string) => extractNumbers(text).map((n) => n.display);

describe('extractNumbers', () => {
  it.each([
    ['₹1,00,000', ['100000']],
    ['100,000', ['100000']],
    ['100000', ['100000']],
    ['2.5%', ['2.5%']],
    ['50 percent', ['50%']],
    ['$1,250.50', ['1250.5']],
    ['100k', ['100000']],
    ['1 lakh', ['100000']],
    ['2 crore', ['20000000']],
    ['1.5 million', ['1500000']],
    ['30 seconds', ['30 s']],
    ['5 mins', ['5 min']],
    ['3 days and 2 hours', ['3 day', '2 h']],
    ['PAY-102 v2 and 3rd', ['102']],
    ['no numbers here', []],
  ])('%s → %j', (text, expected) => {
    expect(values(text)).toEqual(expected);
  });

  it('keeps the raw text for echo search', () => {
    expect(extractNumbers('Limit is ₹1,00,000.')[0]!.raw).toBe('1,00,000');
  });

  it('treats a different currency as a different number', () => {
    expect(extractNumbers('$100')[0]!.key).not.toBe(extractNumbers('€100')[0]!.key);
  });
});

describe('numberChange', () => {
  it('pairs removed and added numbers in order', () => {
    expect(numberChange('Max ₹1,00,000.', 'Max ₹50,000.')).toEqual({
      pairs: ['100000 → 50000'],
      removedRaw: ['1,00,000'],
      rawPairs: [{ before: '1,00,000', after: '50,000' }],
    });
  });
  it('is null when the same numbers are written differently', () => {
    expect(numberChange('Max ₹1,00,000', 'Max INR 100000')).toBeNull();
    expect(numberChange('Max Rs. 500', 'Max ₹500')).toBeNull();
  });
  it('marks numbers only on one side with + and -', () => {
    expect(numberChange('within 5 days', 'within 5 days or 2 hours')).toEqual({
      pairs: ['+2 h'],
      removedRaw: [],
      rawPairs: [{ after: '2' }],
    });
    expect(numberChange('retry 3 times, wait 10 s', 'retry 3 times')).toEqual({
      pairs: ['-10 s'],
      removedRaw: ['10'],
      rawPairs: [{ before: '10' }],
    });
  });
  it('counts repeated numbers (multiset)', () => {
    expect(numberChange('50 and 50', '50')).toMatchObject({ pairs: ['-50'], removedRaw: ['50'] });
  });
});

describe('writtenNumberPairs (shown to people, T-0804)', () => {
  it('keeps the grouping the text used', () => {
    expect(writtenNumberPairs('Max ₹1,00,000.', 'Max ₹50,000.')).toEqual(['1,00,000 → 50,000']);
    expect(writtenNumberPairs('Max $100,000', 'Max $50,000')).toEqual(['100,000 → 50,000']);
  });
  it('keeps units and one-sided changes', () => {
    expect(writtenNumberPairs('fee 2.5%', 'fee 3%')).toEqual(['2.5% → 3%']);
    expect(writtenNumberPairs('within 5 days', 'within 5 days or 2 hours')).toEqual(['+2 h']);
    expect(writtenNumberPairs('retry 3 times, wait 10 s', 'retry 3 times')).toEqual(['-10 s']);
  });
  it('is empty when the same numbers are written differently', () => {
    expect(writtenNumberPairs('Max ₹1,00,000', 'Max INR 100000')).toEqual([]);
  });
  it('uses the full value when a multiplier was written', () => {
    expect(asWritten(extractNumbers('₹1 lakh')[0]!)).toBe('100000');
    expect(asWritten(extractNumbers('1.5k')[0]!)).toBe('1500');
  });
});
