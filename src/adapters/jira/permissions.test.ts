import { describe, expect, it } from 'vitest';
import { hasProjectAdmin } from './permissions';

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
