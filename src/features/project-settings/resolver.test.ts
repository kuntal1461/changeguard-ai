import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/resolver', () => ({
  default: class {
    define() {}
    getDefinitions() {
      return {};
    }
  },
}));
vi.mock('../../operations/production-deps', () => ({ settingsDeps: () => ({}) }));
const update = vi.fn();
vi.mock('../../operations/update-project-settings', () => ({
  getProjectSettings: vi.fn(),
  updateProjectSettings: (...args: unknown[]) => update(...args),
}));

const { projectKeyFrom, saveSettings } = await import('./resolver');

const ctx = { extension: { project: { key: 'PAY', id: '10000' } } };

describe('project settings resolver', () => {
  it('reads the project key Jira passes to the settings page', () => {
    expect(projectKeyFrom(ctx)).toBe('PAY');
    expect(projectKeyFrom({ extension: {} })).toBeUndefined();
    expect(projectKeyFrom(undefined)).toBeUndefined();
  });

  it('takes the project from the context, never from the payload', async () => {
    update.mockResolvedValueOnce({ ok: false, reason: 'forbidden' });
    await saveSettings(ctx, { projectKey: 'OPS', settings: { highRiskPaths: [] } });
    expect(update).toHaveBeenCalledWith({}, 'PAY', { highRiskPaths: [] });
  });

  it('is unavailable outside a project or when the save throws', async () => {
    expect(await saveSettings({}, {})).toEqual({ ok: false, reason: 'unavailable' });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    update.mockRejectedValueOnce(new Error('kvs down'));
    expect(await saveSettings(ctx, {})).toEqual({ ok: false, reason: 'unavailable' });
  });
});
