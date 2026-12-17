import { beforeEach, describe, expect, it } from 'vitest';
import { FakeJira, FakeJiraComments } from '../adapters/jira/fake';
import type { IssueData } from '../adapters/jira/issues';
import { createConfigStore } from '../adapters/storage/config';
import { MemoryStore } from '../adapters/storage/memory';
import { createNotificationLog } from '../adapters/storage/notifications';
import { createRecordStore } from '../adapters/storage/records';
import { pay102Assessed } from '../../test/fixtures/records';
import {
  notificationComment,
  notificationKey,
  notifyApprovers,
  type NotifyDeps,
} from './notify-approvers';
import { openIssue } from './open-issue';
import { cleanReason, saveChangeReason } from './save-change-reason';
import { signOffVersion } from './sign-off-version';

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
let comments: FakeJiraComments;
let deps: NotifyDeps;
let now = '2026-12-16T10:00:00Z';
let ids = 0;

beforeEach(() => {
  now = '2026-12-16T10:00:00Z';
  ids = 0;
  const kv = new MemoryStore();
  jira = new FakeJira();
  comments = new FakeJiraComments();
  deps = {
    jira,
    records: createRecordStore(kv),
    config: createConfigStore(kv),
    comments,
    notifications: createNotificationLog(kv),
    now: () => now,
    newId: () => `e${++ids}`,
    log: () => {},
  };
  jira.put(issue('Maximum transaction amount is 1,00,000.'));
});

/** QA signs off v1, then the PO edits the story: v2, QA stale. */
async function staleQa() {
  await signOffVersion(deps, { issueId: '1', accountId: 'qa-account', role: 'qa' });
  now = '2026-12-16T12:00:00Z';
  jira.put(issue('Maximum transaction amount is 50,000. Premium customers are exempt.'));
  await openIssue(deps, '1');
}

describe('saveChangeReason (T-0805)', () => {
  it('stores the reason on the version and in history', async () => {
    await staleQa();
    now = '2026-12-16T12:01:00Z';
    const { record, outcome } = await saveChangeReason(deps, {
      issueId: '1',
      accountId: 'po-account',
      version: 2,
      reason: '  Compliance asked\n for a lower cap ',
    });
    expect(outcome).toBe('saved');
    expect(record.versions.find((v) => v.v === 2)?.reason).toBe('Compliance asked for a lower cap');
    const stored = await deps.records.load('PAY', '1');
    expect(stored?.audit.at(-1)).toEqual({
      at: now,
      type: 'version',
      by: 'po-account',
      detail: 'Reason for v2: Compliance asked for a lower cap',
    });
  });

  it('saving the same reason twice adds nothing', async () => {
    await staleQa();
    const input = { issueId: '1', accountId: 'po', version: 2, reason: 'Lower cap' };
    await saveChangeReason(deps, input);
    expect((await saveChangeReason(deps, input)).outcome).toBe('unchanged');
    const stored = await deps.records.load('PAY', '1');
    expect(stored?.audit.filter((a) => a.detail.startsWith('Reason'))).toHaveLength(1);
  });

  it('refuses an empty reason or an unknown version', async () => {
    await staleQa();
    await expect(
      saveChangeReason(deps, { issueId: '1', accountId: 'po', version: 2, reason: '  ' }),
    ).rejects.toThrow();
    await expect(
      saveChangeReason(deps, { issueId: '1', accountId: 'po', version: 9, reason: 'x' }),
    ).rejects.toThrow();
  });

  it('cleanReason keeps one line of at most 300 characters', () => {
    expect(cleanReason('a'.repeat(400))).toHaveLength(300);
  });
});

describe('notifyApprovers (T-0805)', () => {
  it('adds one comment that mentions QA and gives the reason', async () => {
    await staleQa();
    await saveChangeReason(deps, {
      issueId: '1',
      accountId: 'po-account',
      version: 2,
      reason: 'Compliance asked for a lower cap',
    });
    const { outcome, roles } = await notifyApprovers(deps, {
      issueId: '1',
      accountId: 'po-account',
    });
    expect(outcome).toBe('notified');
    expect(roles).toEqual(['QA']);
    expect(comments.comments).toHaveLength(1);
    expect(comments.comments[0]!.paragraphs).toEqual([
      [{ text: 'ChangeGuard: a sign-off on this issue is out of date.' }],
      [
        { mention: 'qa-account' },
        {
          text: ' QA approved v1; the story is now v2. Reason given: Compliance asked for a lower cap.',
        },
      ],
      [
        {
          text: 'Please review the changes in the ChangeGuard panel, then re-approve or mark the change as not material.',
        },
      ],
    ]);
    const stored = await deps.records.load('PAY', '1');
    expect(stored?.audit.at(-1)).toMatchObject({ type: 'remediation', by: 'po-account' });
  });

  it('is idempotent per version and code: a second click adds no comment', async () => {
    await staleQa();
    await notifyApprovers(deps, { issueId: '1', accountId: 'po' });
    const again = await notifyApprovers(deps, { issueId: '1', accountId: 'po' });
    expect(again.outcome).toBe('already-notified');
    expect(comments.comments).toHaveLength(1);
  });

  it('writes nothing when no sign-off is stale', async () => {
    await signOffVersion(deps, { issueId: '1', accountId: 'qa-account', role: 'qa' });
    expect((await notifyApprovers(deps, { issueId: '1', accountId: 'po' })).outcome).toBe(
      'nothing-stale',
    );
    expect(comments.comments).toHaveLength(0);
  });

  it('PAY-102 comment names v2 → v3 and the reason', () => {
    const r = pay102Assessed();
    const stale = r.evidence.filter((e) => e.state === 'stale');
    expect(notificationComment(r, stale)[1]).toEqual([
      { mention: 'qa-account' },
      {
        text: ' QA approved v2; the story is now v3. Reason given: Compliance asked for a lower cap.',
      },
    ]);
  });

  it('notificationKey depends on the version and the code, not their order', () => {
    const a = notificationKey(3, { shas: ['b', 'a'], prs: [{ id: 41, headSha: 'x' }] });
    expect(a).toBe('v3|a,b,PR41@x');
    expect(notificationKey(4, { shas: ['a', 'b'], prs: [{ id: 41, headSha: 'x' }] })).not.toBe(a);
  });
});
