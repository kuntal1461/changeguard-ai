import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/resolver', () => ({
  default: class {
    define() {}
    getDefinitions() {
      return {};
    }
  },
}));
vi.mock('../../operations/production-deps', () => ({
  panelDeps: () => ({}),
  notifyDeps: () => ({}),
  remediationDeps: () => ({}),
  ruleFeedbackDeps: () => ({}),
  filterDeps: () => ({}),
  ruleFeedbackLog: () => ({ list: async () => [] }),
}));

const { accountIdFrom, issueIdFrom } = await import('./resolver');

describe('issue panel resolver', () => {
  it('reads the issue id Jira passes to the panel', () => {
    expect(issueIdFrom({ extension: { issue: { id: 10102, key: 'PAY-102' } } })).toBe('10102');
  });

  it('is undefined outside an issue', () => {
    expect(issueIdFrom({ extension: {} })).toBeUndefined();
    expect(issueIdFrom(undefined)).toBeUndefined();
  });

  it('reads the signed-in user from the context, never the payload', () => {
    expect(accountIdFrom({ accountId: 'qa-account' })).toBe('qa-account');
    expect(accountIdFrom({})).toBeUndefined();
    expect(accountIdFrom({ accountId: '' })).toBeUndefined();
  });
});
