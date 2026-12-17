import { beforeEach, describe, expect, it } from 'vitest';
import { FakeJira } from '../adapters/jira/fake';
import type { IssueData } from '../adapters/jira/issues';
import { createConfigStore } from '../adapters/storage/config';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore } from '../adapters/storage/records';
import type { TrackingDeps } from './deps';
import { openIssue } from './open-issue';
import { sameCode, signOffVersion } from './sign-off-version';

const issue = (description: string): IssueData => ({
  id: '1',
  key: 'PAY-1',
  projectKey: 'PAY',
  status: 'In Progress',
  issueType: 'Story',
  tracked: { summary: 'Payment limit', description },
  fixVersions: [],
  links: [],
  subtasks: [],
});

let jira: FakeJira;
let deps: TrackingDeps;
let now = '2026-12-16T10:00:00Z';
let ids = 0;

beforeEach(() => {
  now = '2026-12-16T10:00:00Z';
  ids = 0;
  const kv = new MemoryStore();
  jira = new FakeJira();
  deps = {
    jira,
    records: createRecordStore(kv),
    config: createConfigStore(kv),
    now: () => now,
    newId: () => `e${++ids}`,
    log: () => {},
  };
  jira.put(issue('Maximum transaction amount is 1,00,000.'));
});

describe('signOffVersion (T-0503)', () => {
  it('stores a sign-off as the signed-in user on the current version and code', async () => {
    await openIssue(deps, '1');
    now = '2026-12-16T11:00:00Z';
    const { record, outcome } = await signOffVersion(deps, {
      issueId: '1',
      accountId: 'qa-account',
      role: 'qa',
    });
    expect(outcome).toBe('recorded');
    expect(record.evidence).toEqual([
      {
        id: 'e1',
        kind: 'qa',
        by: 'qa-account',
        at: now,
        version: 1,
        codeBaseline: { shas: [], prs: [] },
        source: 'button',
        state: 'valid',
      },
    ]);
    expect(record.audit.at(-1)).toMatchObject({
      type: 'evidence',
      by: 'qa-account',
      detail: 'QA sign-off recorded on v1 (Sign off button)',
    });
    const stored = await deps.records.load('PAY', '1');
    expect(stored?.evidence).toHaveLength(1);
    expect(stored?.assessment).toBeDefined();
    expect(jira.properties.get('1')).toMatchObject({ stale: 'false' });
  });

  it('works on an issue seen for the first time', async () => {
    const { record } = await signOffVersion(deps, {
      issueId: '1',
      accountId: 'po-account',
      role: 'product',
    });
    expect(record.versions).toHaveLength(1);
    expect(record.evidence[0]).toMatchObject({ kind: 'product', by: 'po-account', version: 1 });
  });

  it('a double click adds nothing', async () => {
    const input = { issueId: '1', accountId: 'qa-account', role: 'qa' as const };
    await signOffVersion(deps, input);
    now = '2026-12-16T10:00:05Z';
    const second = await signOffVersion(deps, input);
    expect(second.outcome).toBe('already-signed-off');
    const stored = await deps.records.load('PAY', '1');
    expect(stored?.evidence).toHaveLength(1);
    expect(stored?.audit.filter((a) => a.type === 'evidence')).toHaveLength(1);
  });

  it('another person or role is a new sign-off', async () => {
    await signOffVersion(deps, { issueId: '1', accountId: 'qa-account', role: 'qa' });
    await signOffVersion(deps, { issueId: '1', accountId: 'qa-2', role: 'qa' });
    const { record } = await signOffVersion(deps, {
      issueId: '1',
      accountId: 'qa-2',
      role: 'uat',
    });
    // The second QA sign-off supersedes the first; UAT is separate.
    expect(record.evidence.map((e) => [e.kind, e.by, e.state])).toEqual([
      ['qa', 'qa-account', 'superseded'],
      ['qa', 'qa-2', 'valid'],
      ['uat', 'qa-2', 'valid'],
    ]);
  });

  it('re-approves a stale sign-off on the new version', async () => {
    await signOffVersion(deps, { issueId: '1', accountId: 'qa-account', role: 'qa' });
    now = '2026-12-16T12:00:00Z';
    jira.put(issue('Maximum transaction amount is 50,000. Premium customers are exempt.'));
    const stale = await openIssue(deps, '1');
    expect(stale.staleRoles).toEqual(['QA']);

    now = '2026-12-16T13:00:00Z';
    const { record } = await signOffVersion(deps, {
      issueId: '1',
      accountId: 'qa-account',
      role: 'qa',
    });
    expect(record.evidence.map((e) => [e.version, e.state])).toEqual([
      [1, 'superseded'],
      [2, 'valid'],
    ]);
    expect(record.audit.at(-1)).toMatchObject({
      type: 'reapproval',
      detail: 'QA re-approved v2 on the current code (Re-approve button)',
    });
    expect(jira.properties.get('1')).toMatchObject({ stale: 'false' });
  });

  it('refuses an unknown role', async () => {
    await expect(
      signOffVersion(deps, { issueId: '1', accountId: 'x', role: 'admin' as never }),
    ).rejects.toThrow(/role/);
  });
});

describe('sameCode', () => {
  it('ignores order', () => {
    expect(
      sameCode(
        {
          shas: ['b', 'a'],
          prs: [
            { id: 2, headSha: 'x' },
            { id: 1, headSha: 'y' },
          ],
        },
        {
          shas: ['a', 'b'],
          prs: [
            { id: 1, headSha: 'y' },
            { id: 2, headSha: 'x' },
          ],
        },
      ),
    ).toBe(true);
    expect(sameCode({ shas: ['a'], prs: [] }, { shas: ['b'], prs: [] })).toBe(false);
  });
});
