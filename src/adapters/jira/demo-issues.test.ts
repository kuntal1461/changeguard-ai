import { describe, expect, it } from 'vitest';
import { findDemoJql } from './demo-issues';

describe('findDemoJql', () => {
  it('searches the label and the summary words, with no search syntax or stray quotes', () => {
    expect(findDemoJql('KAN', 'changeguard-demo', 'Test: limit "₹1,00,000" (premium)')).toBe(
      'project = "KAN" AND labels = "changeguard-demo" AND summary ~ "Test limit 1 00 000 premium"',
    );
  });
});
