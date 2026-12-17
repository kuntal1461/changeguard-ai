import { describe, expect, it } from 'vitest';
import { pay118Assessed } from '../../test/fixtures/records';
import { FakeJira } from '../adapters/jira/fake';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore } from '../adapters/storage/records';
import { getStoredRecord } from './get-stored-record';

function setup() {
  const jira = new FakeJira();
  jira.put({
    id: '10118',
    key: 'PAY-118',
    projectKey: 'PAY',
    status: 'QA Approved',
    issueType: 'Story',
    tracked: { summary: 'Round limit checks', description: 'Round to two decimals.' },
    fixVersions: [],
    links: [],
    subtasks: [],
  });
  return { jira, records: createRecordStore(new MemoryStore()) };
}

describe('getStoredRecord', () => {
  it('returns the stored record without writing anything', async () => {
    const deps = setup();
    await deps.records.save(pay118Assessed());
    const record = await getStoredRecord(deps, '10118');
    expect(record?.issueKey).toBe('PAY-118');
    expect(deps.jira.propertyWrites).toBe(0);
  });

  it('is undefined for an issue never recorded', async () => {
    expect(await getStoredRecord(setup(), '10118')).toBeUndefined();
  });

  it('fails when the user cannot open the issue', async () => {
    await expect(getStoredRecord(setup(), '99999')).rejects.toThrow();
  });
});
