/**
 * An operation-level scenario on fakes, for the panel actions (T-1001 to T-1003, T-0603, T-0903):
 * PAY-1 is signed off by QA on v1, then the limit drops and an exemption is added (v2), so the QA
 * sign-off goes stale with R1 + R4 + R5 + R7 (two linked tests) = 66, High.
 */
import { FakeJira, FakeJiraComments, FakeJiraTasks } from '../../src/adapters/jira/fake';
import type { IssueData } from '../../src/adapters/jira/issues';
import { FakeProjectPermissions } from '../../src/adapters/jira/permissions';
import { FakeVisibility } from '../../src/adapters/jira/visibility';
import { createConfigStore } from '../../src/adapters/storage/config';
import { MemoryStore } from '../../src/adapters/storage/memory';
import { createNotificationLog } from '../../src/adapters/storage/notifications';
import { createRecordStore } from '../../src/adapters/storage/records';
import { createRemediationLog } from '../../src/adapters/storage/remediations';
import { createRuleFeedbackLog } from '../../src/adapters/storage/rule-feedback';
import { openIssue } from '../../src/operations/open-issue';
import { signOffVersion } from '../../src/operations/sign-off-version';

export const V1 = 'Maximum transaction amount is 1,00,000.';
export const V2 = 'Maximum transaction amount is 50,000. Premium customers are exempt.';

export const storyIssue = (description: string): IssueData => ({
  id: '1',
  key: 'PAY-1',
  projectKey: 'PAY',
  status: 'In Progress',
  issueType: 'Story',
  tracked: { summary: 'Payment limit', description },
  fixVersions: [],
  links: [
    { key: 'PAY-10', title: 'Limit test', issueType: 'Test', relation: 'is tested by' },
    { key: 'PAY-11', title: 'Premium test', issueType: 'Test', relation: 'is tested by' },
  ],
  subtasks: [],
});

export function staleStoryWorld(
  options: { visible?: ReadonlySet<string>; canEdit?: boolean } = {},
) {
  const kv = new MemoryStore();
  const jira = new FakeJira();
  const clock = { now: '2026-12-16T10:00:00Z' };
  let ids = 0;
  const comments = new FakeJiraComments();
  const appComments = new FakeJiraComments();
  const tasks = new FakeJiraTasks();
  const notifications = createNotificationLog(kv);
  const deps = {
    jira,
    records: createRecordStore(kv),
    config: createConfigStore(kv),
    now: () => clock.now,
    newId: () => `id${++ids}`,
    log: () => {},
    visibility: new FakeVisibility(options.visible ?? 'all'),
    comments,
    notifications,
    tasks,
    remediations: createRemediationLog(kv),
    permissions: new FakeProjectPermissions(
      new Set(),
      new Set(options.canEdit === false ? [] : ['1']),
    ),
    feedback: createRuleFeedbackLog(kv),
  };
  /** The trigger path: acting as the app, with the severity policy comment. */
  const appDeps = { ...deps, autoNotify: { comments: appComments, notifications } };
  jira.put(storyIssue(V1));

  /** QA signs off v1, then the PO edits: v2, QA stale. */
  async function makeStale() {
    await signOffVersion(deps, { issueId: '1', accountId: 'qa-account', role: 'qa' });
    clock.now = '2026-12-16T12:00:00Z';
    jira.put(storyIssue(V2));
    await openIssue(deps, '1');
  }

  return { kv, jira, clock, comments, appComments, tasks, deps, appDeps, makeStale };
}
