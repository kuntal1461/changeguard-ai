import { describe, expect, it } from 'vitest';
import { areaOf, learnAreas, likelyAreas, MAX_AREAS_PER_COMPONENT } from './code-areas';

describe('areaOf', () => {
  it('is the repository name plus the folder, ending in a slash', () => {
    expect(areaOf('changeguard-demo/payment-service', 'src/payment/Rounding.java')).toBe(
      'payment-service/src/payment/',
    );
    expect(areaOf(undefined, 'src/payment/Rounding.java')).toBe('src/payment/');
  });
  it('keeps at most four folder levels', () => {
    expect(areaOf('w/app', 'src/main/java/com/acme/pay/Limit.java')).toBe('app/src/main/java/com/');
  });
  it('has no area for a file at the repository root', () => {
    expect(areaOf('w/app', 'README.md')).toBeUndefined();
  });
});

describe('learnAreas', () => {
  it('counts each file once under each component of the issue', () => {
    const map = learnAreas({}, ['Payments', 'API'], 'w/payment-service', [
      'src/payment/Rounding.java',
      'src/payment/LimitValidator.java',
      'README.md',
    ]);
    expect(map).toEqual({
      Payments: { 'payment-service/src/payment/': 2 },
      API: { 'payment-service/src/payment/': 2 },
    });
    const again = learnAreas(map, ['Payments'], 'w/payment-service', ['web/checkout/limit.ts']);
    expect(again.Payments).toEqual({
      'payment-service/src/payment/': 2,
      'payment-service/web/checkout/': 1,
    });
  });

  it('does nothing without components or files', () => {
    expect(learnAreas({}, [], 'w/r', ['src/a.ts'])).toEqual({});
    expect(learnAreas({}, ['Payments'], 'w/r', [])).toEqual({});
  });

  it('keeps the most used areas per component', () => {
    const files = Array.from({ length: MAX_AREAS_PER_COMPONENT + 5 }, (_, i) => `d${i}/f.ts`);
    const map = learnAreas({}, ['C'], undefined, [...files, 'd0/g.ts']);
    expect(Object.keys(map.C!)).toHaveLength(MAX_AREAS_PER_COMPONENT);
    expect(map.C!['d0/']).toBe(2);
  });
});

describe('likelyAreas', () => {
  const map = {
    Payments: { 'payment-service/src/payment/': 5, 'payment-service/web/': 1 },
    Checkout: { 'web/checkout/': 3, 'payment-service/src/payment/': 2 },
  };
  it('gives the areas seen at least twice for the issue components, most used first', () => {
    expect(likelyAreas(map, ['Payments'])).toEqual(['payment-service/src/payment/']);
    expect(likelyAreas(map, ['Payments', 'Checkout'])).toEqual([
      'payment-service/src/payment/',
      'web/checkout/',
    ]);
  });
  it('is empty for unknown components', () => {
    expect(likelyAreas(map, ['Other'])).toEqual([]);
    expect(likelyAreas(map, [])).toEqual([]);
  });
});
