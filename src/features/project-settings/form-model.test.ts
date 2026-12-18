import { describe, expect, it } from 'vitest';
import { validateProjectSettings } from '../../operations/update-project-settings';
import { DEFAULT_PROJECT_CONFIG } from '../../shared/config/defaults';
import { fromForm, roleRows, toForm } from './form-model';

describe('settings form model (T-1103)', () => {
  it('shows the default status names per role in title case', () => {
    const form = toForm(DEFAULT_PROJECT_CONFIG);
    expect(form.statuses.qa).toBe('QA Approved');
    expect(form.statuses.product).toBe('PO Approved, Product Approved');
    expect(form.statuses.pr).toBe('');
    expect(form.weights.R14).toBe('1');
    expect(form.highRiskPaths).toBe('');
    expect(form.autoCommentHighRisk).toBe(false);
  });

  it('round-trips the defaults unchanged through the server check', () => {
    const r = validateProjectSettings(
      fromForm(toForm(DEFAULT_PROJECT_CONFIG)),
      DEFAULT_PROJECT_CONFIG,
    );
    expect(r).toEqual({
      ok: true,
      config: { ...DEFAULT_PROJECT_CONFIG, autoCommentHighRisk: false },
    });
  });

  it('round-trips enabling and disabling automatic comments', () => {
    const form = toForm(DEFAULT_PROJECT_CONFIG);
    const enabled = validateProjectSettings(
      fromForm({ ...form, autoCommentHighRisk: true }),
      DEFAULT_PROJECT_CONFIG,
    );
    expect(enabled.ok).toBe(true);
    if (!enabled.ok) throw new Error('valid settings rejected');
    expect(toForm(enabled.config).autoCommentHighRisk).toBe(true);
    const disabled = validateProjectSettings(
      fromForm({ ...toForm(enabled.config), autoCommentHighRisk: false }),
      enabled.config,
    );
    expect(disabled).toMatchObject({ ok: true, config: { autoCommentHighRisk: false } });
  });

  it('sends high-risk paths one per line', () => {
    const form = {
      ...toForm(DEFAULT_PROJECT_CONFIG),
      highRiskPaths: 'src/payment/**\n\n src/auth/** ',
    };
    expect(fromForm(form).highRiskPaths).toEqual(['src/payment/**', 'src/auth/**']);
  });

  it('a status under two roles is rejected by the server', () => {
    const form = toForm(DEFAULT_PROJECT_CONFIG);
    form.statuses.uat = 'QA Approved';
    const r = validateProjectSettings(fromForm(form), DEFAULT_PROJECT_CONFIG);
    expect(r).toEqual({ ok: false, errors: ['status-map'] });
  });

  it('a weight that is not a number is rejected by the server', () => {
    const form = toForm(DEFAULT_PROJECT_CONFIG);
    form.weights.R1 = 'lots';
    const r = validateProjectSettings(fromForm(form), DEFAULT_PROJECT_CONFIG);
    expect(r).toEqual({ ok: false, errors: ['rule-weight'] });
  });

  it('automatic AC field is sent as null', () => {
    expect(fromForm(toForm(DEFAULT_PROJECT_CONFIG)).acFieldId).toBeNull();
  });

  it('names every sign-off role in plain words', () => {
    expect(roleRows().map((r) => r.label)).toEqual([
      'Dev',
      'Tech',
      'QA',
      'Product',
      'UAT',
      'Design',
    ]);
  });
});
