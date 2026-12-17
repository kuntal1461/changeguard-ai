import { describe, expect, it } from 'vitest';
import { DEFAULT_STATUS_MAP } from '../../shared/config/defaults';
import { isNewer, planHistories, type IssueHistory } from './history';

const edit = (id: string, author = 'po', fieldId = 'description'): IssueHistory => ({
  id,
  created: `2026-12-16T06:2${id}:00Z`,
  author,
  items: [{ field: fieldId, fieldId }],
});
const move = (id: string, to: string, author = 'qa'): IssueHistory => ({
  id,
  created: `2026-12-16T06:2${id}:00Z`,
  author,
  items: [{ field: 'status', fieldId: 'status', fromString: 'In QA', toString: to }],
});
const opts = { statusMap: DEFAULT_STATUS_MAP, acFieldId: 'customfield_10050' };

describe('planHistories', () => {
  it('flags a sign-off that was followed by an edit in the same batch (late trigger)', () => {
    const plan = planHistories([edit('1'), move('2', 'QA Approved'), edit('3')], opts);
    expect(plan).toMatchObject({ lastId: '3', lastEditor: 'po', statusChanged: true });
    expect(plan.signOffs).toEqual([
      {
        historyId: '2',
        at: '2026-12-16T06:22:00Z',
        by: 'qa',
        to: 'QA Approved',
        kind: 'qa',
        editedAfter: true,
      },
    ]);
  });

  it('keeps editedAfter false when the edit came before the sign-off', () => {
    const plan = planHistories([edit('1'), move('2', 'QA Approved')], opts);
    expect(plan.signOffs[0]!.editedAfter).toBe(false);
  });

  it('skips history already handled and sorts by id', () => {
    const plan = planHistories([edit('3'), move('2', 'QA Approved'), edit('1')], {
      ...opts,
      after: '2',
    });
    expect(plan).toEqual({ lastId: '3', lastEditor: 'po', statusChanged: false, signOffs: [] });
  });

  it('counts the AC field as tracked and ignores other fields', () => {
    expect(planHistories([edit('1', 'po', 'customfield_10050')], opts).lastEditor).toBe('po');
    expect(planHistories([edit('1', 'po', 'assignee')], opts).lastEditor).toBeUndefined();
  });

  it('counts older entries that name the field but carry no fieldId', () => {
    const old: IssueHistory = {
      id: '1',
      created: 'x',
      author: 'po',
      items: [{ field: 'Fix Version' }],
    };
    expect(planHistories([old], opts).lastEditor).toBe('po');
  });

  it('notes a non-sign-off status change', () => {
    const plan = planHistories([move('1', 'In QA')], opts);
    expect(plan).toMatchObject({ statusChanged: true, signOffs: [] });
  });

  it('compares history ids as numbers', () => {
    expect(isNewer('10', '9')).toBe(true);
    expect(isNewer('9', '10')).toBe(false);
    expect(isNewer('1', undefined)).toBe(true);
  });
});
