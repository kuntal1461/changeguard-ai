import { describe, expect, it } from 'vitest';
import type { JiraRequester } from './client';
import { createJiraTextSearch, echoJql, toTextHit } from './text-search';

describe('jira text search adapter (echoes)', () => {
  it('searches every form as an exact phrase in the project, leaving the issue itself out', () => {
    expect(echoJql('PAY', 'PAY-102', ['1,00,000', '100000'])).toBe(
      'project = "PAY" AND issuekey != "PAY-102" AND (text ~ "\\"1,00,000\\"" OR text ~ "\\"100000\\"") ORDER BY updated DESC',
    );
  });

  it('flattens summary, description and extra fields into lines', () => {
    expect(
      toTextHit(
        {
          id: 10130,
          key: 'PAY-130',
          fields: {
            summary: 'Checkout limit message',
            description: {
              type: 'doc',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Show an error above ₹1,00,000.' }],
                },
              ],
            },
            customfield_1: 'AC: block above 100000',
          },
        },
        ['customfield_1'],
      ),
    ).toEqual({
      id: '10130',
      key: 'PAY-130',
      summary: 'Checkout limit message',
      text: 'Checkout limit message\nShow an error above ₹1,00,000.\nAC: block above 100000',
    });
  });

  it('posts one enhanced search with the text fields', async () => {
    const calls: unknown[] = [];
    const jira: JiraRequester = {
      async json<T>(_path: unknown, init?: { body?: unknown }) {
        calls.push(init?.body);
        return { issues: [{ id: '1', key: 'PAY-1', fields: { summary: 'x' } }] } as T;
      },
      async send() {},
    };
    const hits = await createJiraTextSearch(jira).search('jql', 20);
    expect(hits).toEqual([{ id: '1', key: 'PAY-1', summary: 'x', text: 'x' }]);
    expect(calls).toEqual([{ jql: 'jql', fields: ['summary', 'description'], maxResults: 20 }]);
  });
});
