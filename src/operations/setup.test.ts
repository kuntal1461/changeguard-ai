import { describe, expect, it } from 'vitest';
import { FakeJira } from '../adapters/jira/fake';
import { createConfigStore } from '../adapters/storage/config';
import { MemoryStore } from '../adapters/storage/memory';
import { acFieldFor, ensureSetup, findAcField, readTrackedIssue, rememberProject } from './setup';

describe('ensureSetup', () => {
  it('keeps the known project keys when it re-checks for the AC field (no AC field on the site)', async () => {
    const jira = new FakeJira();
    jira.fields = [{ id: 'summary', name: 'Summary' }];
    const config = createConfigStore(new MemoryStore());
    await config.setGlobal({ projectKeys: ['PAY'], detectedAt: '2026-12-15T00:00:00Z' });
    const deps = { jira, config, now: () => '2026-12-17T00:00:00Z' };
    const next = await ensureSetup(deps);
    expect(next).toEqual({ projectKeys: ['PAY'], detectedAt: '2026-12-17T00:00:00Z' });
    expect(await config.getGlobal()).toEqual(next);
  });

  it('adds the AC field when it appears, still keeping the project keys', async () => {
    const jira = new FakeJira();
    const config = createConfigStore(new MemoryStore());
    await config.setGlobal({ projectKeys: ['PAY'], detectedAt: '2026-12-15T00:00:00Z' });
    const next = await ensureSetup({ jira, config, now: () => '2026-12-17T00:00:00Z' });
    expect(next).toMatchObject({ projectKeys: ['PAY'], acFieldId: 'customfield_10050' });
  });

  it('rememberProject adds a project once and keeps the rest', async () => {
    const config = createConfigStore(new MemoryStore());
    await config.setGlobal({ detectedAt: '2026-12-17T00:00:00Z' });
    await rememberProject({ config }, {}, 'PAY');
    await rememberProject({ config }, {}, 'PAY');
    expect(await config.getGlobal()).toEqual({
      detectedAt: '2026-12-17T00:00:00Z',
      projectKeys: ['PAY'],
    });
  });
});

describe('fresh site (T-1604)', () => {
  it('a failed field lookup never blocks tracking, and is tried again next time', async () => {
    const jira = new FakeJira();
    jira.getFields = async () => {
      throw new Error('403');
    };
    const config = createConfigStore(new MemoryStore());
    const logs: string[] = [];
    const deps = {
      jira,
      config,
      now: () => '2026-12-17T00:00:00Z',
      log: (m: string) => logs.push(m),
    };
    expect(await ensureSetup(deps)).toEqual({});
    expect(await config.getGlobal()).toBeUndefined();
    expect(logs.join()).toMatch(/acceptance criteria field/);
    jira.getFields = async () => [{ id: 'customfield_1', name: 'Acceptance criteria' }];
    expect((await ensureSetup(deps)).acFieldId).toBe('customfield_1');
  });

  it('finds an acceptance criteria field whose name only contains the words', () => {
    expect(
      findAcField([
        { id: 'summary', name: 'Summary' },
        { id: 'customfield_7', name: 'Acceptance Criteria (Gherkin)' },
      ]),
    ).toBe('customfield_7');
    expect(
      findAcField([
        { id: 'customfield_7', name: 'Acceptance Criteria (old)' },
        { id: 'customfield_8', name: 'acceptance criteria' },
      ]),
    ).toBe('customfield_8');
    expect(findAcField([{ id: 'customfield_9', name: 'Accepted by' }])).toBeUndefined();
  });

  it("the project's chosen field wins over the one found on the site", () => {
    expect(acFieldFor({ acFieldId: 'customfield_1' }, { acFieldId: 'customfield_2' })).toBe(
      'customfield_2',
    );
    expect(acFieldFor({ acFieldId: 'customfield_1' }, {})).toBe('customfield_1');
    expect(acFieldFor({}, {})).toBeUndefined();
  });

  it('readTrackedIssue reads the issue again with the project field only when it differs', async () => {
    const jira = new FakeJira();
    jira.put({
      id: '10001',
      key: 'NEW-1',
      projectKey: 'NEW',
      status: 'To Do',
      issueType: 'Task',
      tracked: { summary: 'First story' },
      fixVersions: [],
      links: [],
      subtasks: [],
    });
    const asked: Array<string | undefined> = [];
    const get = jira.getIssue.bind(jira);
    jira.getIssue = async (id: string, field?: string) => {
      asked.push(field);
      return get(id);
    };
    const config = createConfigStore(new MemoryStore());
    const deps = { jira, config };
    const first = await readTrackedIssue(deps, { acFieldId: 'customfield_1' }, '10001');
    expect(first.acFieldId).toBe('customfield_1');
    expect(first.issue.key).toBe('NEW-1');
    expect(first.project.statusMap['in progress']).toBe('dev-start');
    expect(asked).toEqual(['customfield_1']);

    const saved = await config.getProject('NEW');
    await config.setProject('NEW', { ...saved, acFieldId: 'customfield_2' });
    const second = await readTrackedIssue(deps, { acFieldId: 'customfield_1' }, '10001');
    expect(second.acFieldId).toBe('customfield_2');
    expect(asked).toEqual(['customfield_1', 'customfield_1', 'customfield_2']);
  });
});
