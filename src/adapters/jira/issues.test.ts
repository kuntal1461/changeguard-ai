import { describe, expect, it } from 'vitest';
import { toHistories } from './issues';

describe('toHistories', () => {
  it('turns a Jira changelog page into history entries with ISO times', () => {
    expect(
      toHistories({
        total: 1,
        values: [
          {
            id: '10234',
            created: '2026-12-16T11:53:32.123+0530',
            author: { accountId: 'qa-1' },
            items: [{ field: 'status', fieldId: 'status', toString: 'QA Approved' }],
          },
          { id: '10235' },
        ],
      }),
    ).toEqual([
      {
        id: '10234',
        created: '2026-12-16T06:23:32.123Z',
        author: 'qa-1',
        items: [{ field: 'status', fieldId: 'status', toString: 'QA Approved' }],
      },
      { id: '10235', created: '', items: [] },
    ]);
  });
});
