import { describe, expect, it } from 'vitest';
import { FakeJira, FakeJiraFilters } from '../adapters/jira/fake';
import { storyIssue, V1 } from '../../test/fixtures/stale-story';
import { createSavedFilter, readyMadeFilters } from './saved-filters';

describe('ready-made filters (T-0904)', () => {
  it('gives JQL over the indexed property, scoped to the project', () => {
    expect(readyMadeFilters('PAY').map((f) => [f.name, f.jql])).toEqual([
      [
        'ChangeGuard: Stale approvals (PAY)',
        'project = PAY AND changeguardStale = "true" ORDER BY changeguardRisk DESC',
      ],
      [
        'ChangeGuard: Code changed after QA (PAY)',
        'project = PAY AND changeguardQaCodeStale = "true" ORDER BY changeguardRisk DESC',
      ],
    ]);
  });

  it('refuses anything that is not a project key (no JQL injection)', () => {
    expect(() => readyMadeFilters('PAY OR 1=1')).toThrow();
  });

  it('saves the filter once, as the user, after confirmation', async () => {
    const jira = new FakeJira();
    jira.put(storyIssue(V1));
    const filters = new FakeJiraFilters();
    const deps = { jira, filters };
    const input = { issueId: '1', filter: 'stale-approvals' as const, confirm: true as const };
    const first = await createSavedFilter(deps, input);
    expect(first.outcome).toBe('created');
    expect(filters.filters).toEqual([
      {
        id: '10000',
        name: 'ChangeGuard: Stale approvals (PAY)',
        jql: 'project = PAY AND changeguardStale = "true" ORDER BY changeguardRisk DESC',
      },
    ]);
    expect((await createSavedFilter(deps, input)).outcome).toBe('exists');
    expect(filters.filters).toHaveLength(1);
    await expect(
      createSavedFilter(deps, { ...input, confirm: undefined } as unknown as typeof input),
    ).rejects.toThrow();
  });

  it('updates the earlier built-in code filter in place and preserves customized filters', async () => {
    const jira = new FakeJira();
    jira.put(storyIssue(V1));
    const filters = new FakeJiraFilters();
    const name = 'ChangeGuard: Code changed after QA (PAY)';
    filters.filters.push({
      id: '1',
      name,
      jql: 'project = PAY AND changeguardDrift = "code" ORDER BY changeguardRisk DESC',
    });
    const input = { issueId: '1', filter: 'code-after-qa' as const, confirm: true as const };
    expect(await createSavedFilter({ jira, filters }, input)).toMatchObject({
      outcome: 'updated',
      filter: { id: '1', jql: readyMadeFilters('PAY')[1]!.jql },
    });
    filters.filters[0]!.jql = 'project = PAY AND priority = High';
    expect(await createSavedFilter({ jira, filters }, input)).toMatchObject({ outcome: 'exists' });
    expect(filters.filters[0]!.jql).toBe('project = PAY AND priority = High');
  });
});
