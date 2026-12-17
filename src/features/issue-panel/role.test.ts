import { describe, expect, it } from 'vitest';
import { pay102Assessed, pay118Assessed } from '../../../test/fixtures/records';
import { inferRole, roleView, TAB_ORDER } from './role';

const tab = (i: number) => TAB_ORDER[i];

describe('inferRole (T-0806)', () => {
  it('QA who signed off PAY-102 → QA', () => {
    expect(inferRole(pay102Assessed(), 'qa-account')).toEqual({ role: 'qa', because: 'sign-off' });
  });
  it('the product owner who edited PAY-102 → product owner', () => {
    expect(inferRole(pay102Assessed(), 'po-account')).toEqual({ role: 'product', because: 'edit' });
  });
  it('a developer who pushed to PAY-118 → developer (newest activity wins)', () => {
    expect(inferRole(pay118Assessed(), 'dev-account')).toEqual({ role: 'dev', because: 'code' });
  });
  it('a developer whose newest activity is a dev-start sign-off → developer', () => {
    expect(inferRole(pay102Assessed(), 'dev-account')).toEqual({
      role: 'dev',
      because: 'sign-off',
    });
  });
  it('someone with no activity, or no viewer → none', () => {
    expect(inferRole(pay102Assessed(), 'stranger')).toBeNull();
    expect(inferRole(pay102Assessed(), undefined)).toBeNull();
  });
  it('newer edit beats an older sign-off by the same person', () => {
    const r = pay102Assessed();
    r.versions[r.versions.length - 1]!.by = 'qa-account';
    expect(inferRole(r, 'qa-account')).toEqual({ role: 'product', because: 'edit' });
  });
});

describe('roleView (T-0806)', () => {
  it('opens QA on Impact, PO on What changed, Dev on Code', () => {
    expect(tab(roleView(pay102Assessed(), 'qa-account', undefined).defaultTab)).toBe('impact');
    expect(tab(roleView(pay102Assessed(), 'po-account', undefined).defaultTab)).toBe('whatChanged');
    expect(tab(roleView(pay118Assessed(), 'dev-account', undefined).defaultTab)).toBe('code');
  });
  it('says why it opened there', () => {
    expect(roleView(pay102Assessed(), 'qa-account', undefined)).toMatchObject({
      role: 'qa',
      chosen: false,
      note: 'Opened on Impact for QA, based on your sign-offs. Every tab is still available.',
      projectPage: false,
    });
  });
  it('a picked view wins; release manager opens on Risk with the project page link', () => {
    const v = roleView(pay102Assessed(), 'qa-account', 'release');
    expect(v).toMatchObject({ role: 'release', chosen: true, projectPage: true });
    expect(tab(v.defaultTab)).toBe('risk');
    expect(v.options[0]).toEqual({ value: 'auto', label: 'Automatic (QA)' });
    expect(v.options.map((o) => o.value)).toEqual(['auto', 'qa', 'product', 'dev', 'release']);
  });
  it('with no activity and no choice, opens on What changed', () => {
    const v = roleView(pay102Assessed(), 'stranger', undefined);
    expect(v).toMatchObject({ role: null, defaultTab: 0, projectPage: false });
    expect(v.options[0]!.label).toBe('Automatic');
  });
});
