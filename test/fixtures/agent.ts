/**
 * The agent operations' world (T-1401): PAY-102 (requirement drift) and PAY-118 (code drift)
 * stored and matching their live issues, behind fakes for Jira, search, tasks and storage.
 */
import {
  FakeJira,
  FakeJiraComments,
  FakeJiraSearch,
  FakeJiraTasks,
} from '../../src/adapters/jira/fake';
import type { IssueData } from '../../src/adapters/jira/issues';
import { FakeVisibility, type IssueVisibilityPort } from '../../src/adapters/jira/visibility';
import { createConfigStore } from '../../src/adapters/storage/config';
import { MemoryStore } from '../../src/adapters/storage/memory';
import { createNotificationLog } from '../../src/adapters/storage/notifications';
import { createRecordStore } from '../../src/adapters/storage/records';
import { createRemediationLog } from '../../src/adapters/storage/remediations';
import { normaliseFields } from '../../src/core/requirement/normalise';
import { snapshot } from '../../src/core/requirement/snapshot';
import type { IssueRecord } from '../../src/core/types';
import type { RemediationDeps } from '../../src/operations/create-remediation-tasks';
import type { NotifyDeps } from '../../src/operations/notify-approvers';
import { AC_MATCH_SIMILARITY } from '../../src/shared/config/defaults';
import { PAY_102 } from './pay-102';
import { pay102Assessed, pay118Assessed } from './records';

export const SITE = 'https://example.atlassian.net';

export const PAY_102_LIVE: IssueData = {
  id: '10102',
  key: 'PAY-102',
  projectKey: 'PAY',
  status: 'QA Approved',
  issueType: 'Story',
  tracked: { summary: 'Implement payment transaction limit', description: PAY_102.descriptionV3 },
  fixVersions: [{ name: '2.4', released: false }],
  links: [],
  subtasks: [],
};

export const PAY_118_LIVE: IssueData = {
  ...PAY_102_LIVE,
  id: '10118',
  key: 'PAY-118',
  tracked: {
    summary: 'Implement payment transaction limit',
    description: 'Round limit checks to two decimals.',
  },
};

/** Make the stored latest version match the live issue, so reads do not record a new version. */
function matchLive(record: IssueRecord, live: IssueData): IssueRecord {
  const latest = record.versions[record.versions.length - 1]!;
  latest.hash = snapshot(normaliseFields(live.tracked), latest.acItems, AC_MATCH_SIMILARITY).hash;
  return record;
}

/** PAY-102 with acceptance criteria and the classified v3 change, as the engine stores them. */
export function pay102ForAgent(): IssueRecord {
  const r = pay102Assessed();
  const v2 = r.versions[1]!;
  const v3 = r.versions[2]!;
  v2.acItems = [
    { id: 'AC-1', text: 'Reject payments above ₹1,00,000' },
    { id: 'AC-2', text: 'Show the limit in the error message' },
  ];
  v3.acItems = [
    { id: 'AC-1', text: 'Reject payments above ₹50,000' },
    { id: 'AC-2', text: 'Show the limit in the error message' },
    { id: 'AC-3', text: 'Premium customers are exempt' },
  ];
  v3.diffFromPrevious = [
    {
      field: 'acceptanceCriteria',
      acId: 'AC-1',
      class: 'material',
      numbers: ['100000 → 50000'],
      removedValues: ['1,00,000'],
    },
    { field: 'acceptanceCriteria', acId: 'AC-3', class: 'material', conditions: ['+exempt'] },
    {
      field: 'description',
      class: 'material',
      numbers: ['100000 → 50000'],
      removedValues: ['1,00,000'],
    },
  ];
  // PAY-110 covers the changed AC-1; PAY-111 covers only AC-2, which did not change.
  for (const i of r.assessment!.impact) {
    if (i.key === 'PAY-110') i.covers = ['AC-1'];
    if (i.key === 'PAY-111') i.covers = ['AC-2'];
  }
  return matchLive(r, PAY_102_LIVE);
}

/** PAY-118 after commit 7a8b9c, with its two linked tests in the impact set. */
export function pay118ForAgent(): IssueRecord {
  const r = pay118Assessed();
  r.assessment!.impact = [
    { kind: 'test', key: 'PAY-119', action: 'Retest' },
    { kind: 'test', key: 'PAY-120', action: 'Retest' },
  ];
  return matchLive(r, PAY_118_LIVE);
}

export interface AgentWorld {
  deps: RemediationDeps & NotifyDeps;
  jira: FakeJira;
  search: FakeJiraSearch;
  tasks: FakeJiraTasks;
  comments: FakeJiraComments;
  kv: MemoryStore;
  log: string[];
}

export async function agentWorld(
  visibility: IssueVisibilityPort = new FakeVisibility(),
): Promise<AgentWorld> {
  const kv = new MemoryStore();
  const jira = new FakeJira();
  jira.put(PAY_102_LIVE);
  jira.put(PAY_118_LIVE);
  const records = createRecordStore(kv);
  await records.save(pay102ForAgent());
  await records.save(pay118ForAgent());
  const search = new FakeJiraSearch();
  const tasks = new FakeJiraTasks();
  const comments = new FakeJiraComments();
  const log: string[] = [];
  const deps: RemediationDeps & {
    comments: FakeJiraComments;
    notifications: ReturnType<typeof createNotificationLog>;
  } = {
    jira,
    records,
    config: createConfigStore(kv),
    now: () => '2026-12-17T10:00:00Z',
    newId: () => 'id',
    log: (m) => log.push(m),
    visibility,
    comments,
    notifications: createNotificationLog(kv),
    tasks,
    remediations: createRemediationLog(kv),
  };
  return { deps, jira, search, tasks, comments, kv, log };
}
