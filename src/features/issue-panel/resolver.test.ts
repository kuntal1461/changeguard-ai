import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/resolver', () => ({
  default: class {
    define() {}
    getDefinitions() {
      return {};
    }
  },
}));

const { helloFor } = await import('./resolver');

describe('issue panel hello resolver', () => {
  it('names the issue when Jira passes one', () => {
    expect(helloFor('PAY-102').detail).toBe('Watching PAY-102 for changes after sign-off.');
  });

  it('still answers without an issue key', () => {
    expect(helloFor(undefined).detail).toBeNull();
  });
});
