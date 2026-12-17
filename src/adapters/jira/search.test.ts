import { describe, expect, it } from 'vitest';
import type { JiraRequester } from './client';
import { createJiraSearch, jqlString, toSearchedIssue, toVersions } from './search';

describe('jira search adapter', () => {
  it('quotes JQL strings', () => {
    expect(jqlString('2.4')).toBe('"2.4"');
    expect(jqlString('a"b\\c')).toBe('"a\\"b\\\\c"');
  });

  it("maps issues (with each fix version's released flag) and versions", () => {
    expect(
      toSearchedIssue({
        id: '10102',
        key: 'PAY-102',
        fields: {
          summary: 'Limit',
          status: { name: 'QA Approved' },
          fixVersions: [{ name: '2.4' }, { name: '2.3', released: true }],
          assignee: { displayName: 'Dev One' },
        },
      }),
    ).toEqual({
      id: '10102',
      key: 'PAY-102',
      summary: 'Limit',
      status: 'QA Approved',
      fixVersions: ['2.4', '2.3'],
      fixVersionDetails: [
        { name: '2.4', released: false },
        { name: '2.3', released: true },
      ],
      assignee: 'Dev One',
    });
    expect(toVersions([{ id: 1, name: '2.4', released: false }, { id: 2 }])).toEqual([
      { id: '1', name: '2.4', released: false, archived: false },
    ]);
    expect(
      toSearchedIssue({
        id: '1',
        key: 'PAY-1',
        fields: {
          status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
          assignee: { displayName: 'Dev', accountId: 'acc-1' },
        },
      }),
    ).toMatchObject({ assigneeAccountId: 'acc-1', statusCategory: 'indeterminate' });
  });

  it('follows page tokens up to the limit', async () => {
    const bodies: unknown[] = [];
    const page = (n: number, token?: string) => ({
      issues: Array.from({ length: n }, (_, i) => ({ id: String(i), key: `PAY-${i}` })),
      ...(token ? { nextPageToken: token, isLast: false } : { isLast: true }),
    });
    const pages = [page(100, 't1'), page(100, 't2'), page(5)];
    const jira = {
      json: async (_path: unknown, init?: { body?: unknown }) => {
        bodies.push(init?.body);
        return pages.shift();
      },
      send: async () => undefined,
    } as unknown as JiraRequester;
    const all = await createJiraSearch(jira).search('project = "PAY"', 300);
    expect(all.issues.length).toBe(205);
    expect(all.truncated).toBe(false);
    expect(bodies[1]).toMatchObject({ nextPageToken: 't1', maxResults: 100 });

    pages.push(page(100, 't1'), page(100, 't2'));
    const capped = await createJiraSearch(jira).search('project = "PAY"', 150);
    expect(capped.issues.length).toBe(150);
    expect(capped.truncated).toBe(true);
  });
});
