import { describe, expect, it } from 'vitest';
import { disabledConfluenceSearch, echoCql, toPageHit } from './cql';

describe('confluence CQL adapter (echoes)', () => {
  it('searches pages for every form as an exact phrase, optionally in some spaces', () => {
    expect(echoCql(['1,00,000', '100000'])).toBe(
      'type = page AND (text ~ "\\"1,00,000\\"" OR text ~ "\\"100000\\"")',
    );
    expect(echoCql(['except weekends'], ['PAY'])).toBe(
      'type = page AND space in ("PAY") AND (text ~ "\\"except weekends\\"")',
    );
  });

  it('maps page results and cleans highlight marks from the excerpt', () => {
    expect(
      toPageHit({
        content: { id: 9001, title: 'Payment limits spec', type: 'page' },
        excerpt: 'The cap is @@@hl@@@1,00,000@@@endhl@@@ &amp; applies to UPI',
      }),
    ).toEqual({
      pageId: '9001',
      title: 'Payment limits spec',
      text: 'Payment limits spec\nThe cap is 1,00,000 & applies to UPI',
    });
    expect(toPageHit({ content: { id: 1, type: 'blogpost' } })).toBeUndefined();
    expect(toPageHit({})).toBeUndefined();
  });

  it('finds nothing while Confluence is not switched on', async () => {
    expect(disabledConfluenceSearch.enabled).toBe(false);
    expect(await disabledConfluenceSearch.search('x', 10)).toEqual([]);
  });
});
