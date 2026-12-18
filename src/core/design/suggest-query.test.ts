import { describe, expect, it } from 'vitest';
import { cqlString, designKeywords, designSearchCql, rankSuggestions } from './suggest-query';

describe('designKeywords', () => {
  it('keeps distinct meaningful words, longest first', () => {
    expect(designKeywords('Implement the UPI payment transaction limit for payments')).toEqual([
      'transaction',
      'payments',
      'payment',
      'limit',
    ]);
    expect(designKeywords('Fix it')).toEqual([]);
  });
});

describe('cqlString', () => {
  it('escapes quotes and backslashes', () => {
    expect(cqlString('a "b" \\c')).toBe('"a \\"b\\" \\\\c"');
  });
});

describe('designSearchCql', () => {
  it('searches by issue key, epic, components and summary keywords', () => {
    expect(
      designSearchCql({
        issueKey: 'PAY-2',
        summary: 'UPI transaction limit',
        components: ['Payments'],
        epic: { key: 'PAY-1', summary: 'Checkout limits' },
      }),
    ).toBe(
      'type = page AND (text ~ "PAY-2" OR text ~ "PAY-1" OR title ~ "Payments" OR title ~ "transaction" OR title ~ "limit" OR title ~ "checkout" OR title ~ "limits") ORDER BY lastmodified DESC',
    );
  });

  it('never lets input break out of a string', () => {
    const cql = designSearchCql({
      issueKey: 'bad" OR 1=1',
      summary: '',
      components: ['x" OR type = blogpost'],
    })!;
    expect(cql).toBe(
      'type = page AND (title ~ "x\\" OR type = blogpost") ORDER BY lastmodified DESC',
    );
  });

  it('returns undefined with nothing to search for', () => {
    expect(designSearchCql({ issueKey: '', summary: 'Fix it' })).toBeUndefined();
  });
});

describe('rankSuggestions', () => {
  const input = { issueKey: 'PAY-2', summary: 'UPI transaction limit', components: ['Payments'] };

  it('puts design pages and title matches first and leaves out linked pages', () => {
    const ranked = rankSuggestions(
      [
        { pageId: '1', title: 'Team lunch notes' },
        { pageId: '2', title: 'Payments limit design' },
        { pageId: '3', title: 'Already linked design' },
        { pageId: '2', title: 'Payments limit design' },
      ],
      input,
      ['3'],
    );
    expect(ranked.map((r) => r.pageId)).toEqual(['2', '1']);
    expect(ranked[0]!.why).toEqual({
      designTitle: true,
      words: ['limit'],
      components: ['payments'],
    });
  });

  it('caps the list', () => {
    const hits = Array.from({ length: 9 }, (_, i) => ({ pageId: String(i), title: `Page ${i}` }));
    expect(rankSuggestions(hits, input, [], 5)).toHaveLength(5);
  });
});
