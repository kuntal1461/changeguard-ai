import { describe, expect, it } from 'vitest';
import { shaMatch } from './sha';

describe('shaMatch', () => {
  const full = '7a8b9cd0e1f2a3b4c5d6e7f8091a2b3c4d5e6f70';
  it('matches equal ids and short/full forms of the same commit', () => {
    expect(shaMatch('7a8b9c', '7a8b9c')).toBe(true);
    expect(shaMatch(full, '7a8b9cd0e1f2')).toBe(true);
    expect(shaMatch('7A8B9CD0E1F2', full)).toBe(true);
  });
  it('does not match different commits or very short prefixes', () => {
    expect(shaMatch(full, 'd4e5f6a7b8c9')).toBe(false);
    expect(shaMatch(full, '7a8b9c')).toBe(false);
  });
});
