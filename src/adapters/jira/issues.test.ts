import { describe, expect, it } from 'vitest';
import {
  HISTORY_MAX_PAGES,
  readChangelog,
  toHistories,
  toIssueData,
  type RawChangelogPage,
} from './issues';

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

describe('readChangelog (L1: page back to the high-water mark)', () => {
  /** A changelog of `total` entries with ids 1..total, served 100 per page, oldest first. */
  const server = (total: number) => {
    const calls: number[] = [];
    const fetchPage = async (startAt: number): Promise<RawChangelogPage> => {
      calls.push(startAt);
      const values = Array.from(
        { length: Math.max(0, Math.min(100, total - startAt)) },
        (_, i) => ({
          id: String(startAt + i + 1),
          created: '2026-12-16T06:00:00Z',
        }),
      );
      return { total, values };
    };
    return { calls, fetchPage };
  };
  const ids = (r: { histories: Array<{ id: string }> }) => r.histories.map((h) => Number(h.id));

  it('reads one page when the history is short', async () => {
    const s = server(40);
    const r = await readChangelog(s.fetchPage, '10');
    expect(s.calls).toEqual([0]);
    expect(r).toMatchObject({ fromStart: true, complete: true });
    expect(ids(r)).toHaveLength(40);
  });

  it('pages back until it reaches the stored mark, oldest first', async () => {
    const s = server(350);
    const r = await readChangelog(s.fetchPage, '120');
    expect(s.calls).toEqual([0, 250, 150, 50]);
    expect(r).toMatchObject({ fromStart: false, complete: true });
    expect(ids(r)[0]).toBe(51);
    expect(ids(r).at(-1)).toBe(350);
    expect(ids(r)).toEqual([...ids(r)].sort((a, b) => a - b));
  });

  it('reuses the first page when it pages back to the start', async () => {
    const s = server(250);
    const r = await readChangelog(s.fetchPage, '20');
    expect(s.calls).toEqual([0, 150, 50]);
    expect(r).toMatchObject({ fromStart: true, complete: true });
    expect(ids(r)).toHaveLength(250);
    expect(new Set(ids(r)).size).toBe(250);
  });

  it('stops at the page cap and says older entries were not read', async () => {
    const s = server(1000);
    const r = await readChangelog(s.fetchPage, '5');
    expect(s.calls).toHaveLength(1 + HISTORY_MAX_PAGES);
    expect(r).toMatchObject({ fromStart: false, complete: false });
    expect(ids(r)[0]).toBe(1000 - 100 * HISTORY_MAX_PAGES + 1);
  });

  it('reads only the latest page when there is no mark yet', async () => {
    const s = server(300);
    const r = await readChangelog(s.fetchPage);
    expect(s.calls).toEqual([0, 200]);
    expect(ids(r)[0]).toBe(201);
  });
});

describe('toIssueData security level', () => {
  const raw = (fields: Record<string, unknown>) => ({ id: '1', key: 'PAY-1', fields });
  it('marks an issue with a security level as restricted', () => {
    expect(toIssueData(raw({ security: { id: '10000', name: 'Staff' } })).restricted).toBe(true);
  });
  it('marks an issue without a security level as not restricted', () => {
    expect(toIssueData(raw({})).restricted).toBe(false);
    expect(toIssueData(raw({ security: null })).restricted).toBe(false);
  });
});
