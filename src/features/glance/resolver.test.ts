import { describe, expect, it, vi } from 'vitest';
import { pay102Assessed } from '../../../test/fixtures/records';

vi.mock('@forge/resolver', () => ({
  default: class {
    define() {}
    getDefinitions() {
      return {};
    }
  },
}));
vi.mock('../../operations/production-deps', () => ({ productionDeps: () => ({}) }));
const stored = vi.fn();
vi.mock('../../operations/get-stored-record', () => ({
  getStoredRecord: (...args: unknown[]) => stored(...args),
}));

const { getGlance, issueIdFrom } = await import('./resolver');

describe('glance resolver', () => {
  it('reads the issue id Jira passes to the sidebar', () => {
    expect(issueIdFrom({ extension: { issue: { id: 10102, key: 'PAY-102' } } })).toBe('10102');
    expect(issueIdFrom({ extension: {} })).toBeUndefined();
  });

  it('returns the glance for the stored record', async () => {
    stored.mockResolvedValueOnce(pay102Assessed());
    expect(await getGlance('10102')).toMatchObject({ ok: true, view: { label: 'Stale' } });
  });

  it('is not ok when the issue cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stored.mockRejectedValueOnce(new Error('403'));
    expect(await getGlance('10102')).toEqual({ ok: false });
  });
});
