import { describe, expect, it } from 'vitest';
import { evidenceKindFor, statusTransition } from './status-map';
import { DEFAULT_STATUS_MAP } from '../../shared/config/defaults';

describe('evidenceKindFor', () => {
  it.each([
    ['In Progress', 'dev-start'],
    ['QA Approved', 'qa'],
    ['  qa approved ', 'qa'],
    ['PO Approved', 'product'],
    ['Product Approved', 'product'],
    ['UAT Passed', 'uat'],
    ['Design Reviewed', 'design-review'],
  ] as const)('%s → %s', (status, kind) => {
    expect(evidenceKindFor(status, DEFAULT_STATUS_MAP)).toBe(kind);
  });

  it('returns undefined for statuses that are not evidence', () => {
    expect(evidenceKindFor('To Do', DEFAULT_STATUS_MAP)).toBeUndefined();
    expect(evidenceKindFor('Done', DEFAULT_STATUS_MAP)).toBeUndefined();
  });

  it('lets a project override or add names', () => {
    const map = { ...DEFAULT_STATUS_MAP, 'tested ok': 'qa' as const };
    expect(evidenceKindFor('Tested OK', map)).toBe('qa');
  });
});

describe('statusTransition', () => {
  it('finds the status change in a changelog', () => {
    const changelog = {
      items: [
        { field: 'description', fromString: 'a', toString: 'b' },
        { field: 'status', fieldId: 'status', fromString: 'In QA', toString: 'QA Approved' },
      ],
    };
    expect(statusTransition(changelog)).toEqual({ from: 'In QA', to: 'QA Approved' });
  });

  it('is undefined when the status did not change', () => {
    expect(
      statusTransition({ items: [{ field: 'summary', fromString: 'a', toString: 'b' }] }),
    ).toBeUndefined();
    expect(statusTransition(undefined)).toBeUndefined();
    expect(statusTransition({ items: [{ field: 'status' }] })).toBeUndefined();
  });
});
