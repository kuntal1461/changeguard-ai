import { describe, expect, it } from 'vitest';
import { hasEditOrAdmin, hasProjectAdmin } from './permissions';

describe('hasProjectAdmin', () => {
  it('reads ADMINISTER_PROJECTS from mypermissions', () => {
    expect(
      hasProjectAdmin({ permissions: { ADMINISTER_PROJECTS: { havePermission: true } } }),
    ).toBe(true);
    expect(
      hasProjectAdmin({ permissions: { ADMINISTER_PROJECTS: { havePermission: false } } }),
    ).toBe(false);
  });

  it('is false when Jira leaves the permission out', () => {
    expect(hasProjectAdmin({})).toBe(false);
    expect(hasProjectAdmin({ permissions: {} })).toBe(false);
  });
});

describe('hasProjectAdmin for Jira admins', () => {
  it('counts a Jira admin (global ADMINISTER) without the project admin role', () => {
    expect(
      hasProjectAdmin({
        permissions: {
          ADMINISTER_PROJECTS: { havePermission: false },
          ADMINISTER: { havePermission: true },
        },
      }),
    ).toBe(true);
  });
});

describe('hasEditOrAdmin', () => {
  it('is true with EDIT_ISSUES or ADMINISTER_PROJECTS', () => {
    expect(hasEditOrAdmin({ permissions: { EDIT_ISSUES: { havePermission: true } } })).toBe(true);
    expect(
      hasEditOrAdmin({
        permissions: {
          EDIT_ISSUES: { havePermission: false },
          ADMINISTER_PROJECTS: { havePermission: true },
        },
      }),
    ).toBe(true);
    expect(hasEditOrAdmin({ permissions: { EDIT_ISSUES: { havePermission: false } } })).toBe(false);
    expect(hasEditOrAdmin({})).toBe(false);
  });
});
