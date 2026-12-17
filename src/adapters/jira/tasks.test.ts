import { describe, expect, it } from 'vitest';
import { toSavedFilter } from './filters';
import { taskBody } from './tasks';

describe('retest task body (T-1001)', () => {
  it('is a Task in the story project with an ADF description', () => {
    expect(
      taskBody({ projectKey: 'PAY', summary: 'Retest PAY-10', description: [[{ text: 'Why' }]] }),
    ).toEqual({
      fields: {
        project: { key: 'PAY' },
        issuetype: { name: 'Task' },
        summary: 'Retest PAY-10',
        description: {
          type: 'doc',
          version: 1,
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Why' }] }],
        },
      },
    });
  });
});

describe('toSavedFilter (T-0904)', () => {
  it('reads id, name, jql and link', () => {
    expect(toSavedFilter({ id: 10001, name: 'A', jql: 'x', viewUrl: 'u' })).toEqual({
      id: '10001',
      name: 'A',
      jql: 'x',
      viewUrl: 'u',
    });
  });
});
