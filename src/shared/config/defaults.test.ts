import { describe, expect, it } from 'vitest';
import { BAND_THRESHOLDS, CAPS, DEFAULT_PROJECT_CONFIG, RULES } from './defaults';

const points = (id: string) => RULES.find((r) => r.id === id)?.points;

describe('default configuration matches the PRD', () => {
  it('defines rules R1 to R17 exactly once', () => {
    expect(RULES.map((r) => r.id)).toEqual(Array.from({ length: 17 }, (_, i) => `R${i + 1}`));
  });

  it('reproduces worked example A (PAY-102) = 94 from the rule points', () => {
    // R1 + R4 + R5 + R7 (3 tests) + R8 + R9 + R11 (2 echoes) + R12
    const total =
      points('R1')! +
      points('R4')! +
      points('R5')! +
      3 * points('R7')! +
      points('R8')! +
      points('R9')! +
      2 * points('R11')! +
      points('R12')!;
    expect(total).toBe(94);
  });

  it('reproduces worked example B (PAY-118) = 76 from the rule points', () => {
    // R1 + R13 + R14 + R7 (2 tests) + R8 + R9
    const total =
      points('R1')! +
      points('R13')! +
      points('R14')! +
      2 * points('R7')! +
      points('R8')! +
      points('R9')!;
    expect(total).toBe(76);
  });

  it('orders bands from Critical down to Low', () => {
    expect(BAND_THRESHOLDS.map((b) => b.band)).toEqual(['Critical', 'High', 'Medium', 'Low']);
  });

  it('gives every rule a default weight of 1 and keeps the release gate off', () => {
    expect(Object.values(DEFAULT_PROJECT_CONFIG.ruleWeights).every((w) => w === 1)).toBe(true);
    expect(DEFAULT_PROJECT_CONFIG.releaseGate.enabled).toBe(false);
  });

  it('keeps the storage caps from the architecture doc', () => {
    expect(CAPS).toEqual({
      versions: 20,
      codeEvents: 50,
      auditEntries: 50,
      echoes: 10,
      filesPerPr: 100,
    });
  });
});
