import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/resolver', () => ({
  default: class {
    define() {}
    getDefinitions() {
      return {};
    }
  },
}));
vi.mock('../../operations/production-deps', () => ({ productionDeps: () => ({}) }));

const { issueIdFrom } = await import('./resolver');

describe('issue panel resolver', () => {
  it('reads the issue id Jira passes to the panel', () => {
    expect(issueIdFrom({ extension: { issue: { id: 10102, key: 'PAY-102' } } })).toBe('10102');
  });

  it('is undefined outside an issue', () => {
    expect(issueIdFrom({ extension: {} })).toBeUndefined();
    expect(issueIdFrom(undefined)).toBeUndefined();
  });
});
