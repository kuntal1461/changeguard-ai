import { describe, expect, it } from 'vitest';
import { collapse } from './collapse';

describe('collapse', () => {
  const items = [1, 2, 3, 4, 5, 6, 7, 8];
  it('shows 5 and counts the rest', () => {
    expect(collapse(items, false)).toEqual({ shown: [1, 2, 3, 4, 5], more: 3 });
  });
  it('shows everything when expanded or short', () => {
    expect(collapse(items, true).more).toBe(0);
    expect(collapse([1, 2, 3, 4, 5], false)).toEqual({ shown: [1, 2, 3, 4, 5], more: 0 });
  });
});
