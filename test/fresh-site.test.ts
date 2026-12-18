/**
 * T-1604: a brand-new site with no setup. Jira's default workflow (To Do, In Progress, Done),
 * no "Test" issue type, no acceptance criteria field, no ChangeGuard config. The path from the
 * first issue to a stale sign-off must work with nothing configured.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { FakeJira } from '../src/adapters/jira/fake';
import type { IssueData } from '../src/adapters/jira/issues';
import { createConfigStore } from '../src/adapters/storage/config';
import { MemoryStore } from '../src/adapters/storage/memory';
import { createRecordStore } from '../src/adapters/storage/records';
import type { TrackingDeps } from '../src/operations/deps';
import { openIssue } from '../src/operations/open-issue';
import { recordRequirementChange } from '../src/operations/record-requirement-change';
import { signOffVersion } from '../src/operations/sign-off-version';
import { headlineFor, panelView } from '../src/features/issue-panel/view-model';
import { copy } from '../src/shared/copy';

const adf = (text: string) => ({
  type: 'doc',
  version: 1,
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

const issue = (description: string, status = 'To Do'): IssueData => ({
  id: '10000',
  key: 'KAN-1',
  projectKey: 'KAN',
  status,
  issueType: 'Task',
  tracked: { summary: 'Checkout limit', description: adf(description) },
  fixVersions: [],
  links: [],
  subtasks: [],
});

let clock: number;
let kv: MemoryStore;
let jira: FakeJira;
let deps: TrackingDeps;
const at = (minutes: number) =>
  new Date(Date.parse('2026-12-20T10:00:00Z') + minutes * 60_000).toISOString();

/** An edit as Jira makes it: new field value, a history entry, and the event that carries it. */
function edit(description: string, author = 'judge') {
  jira.put(issue(description));
  const items = [{ field: 'description', fieldId: 'description' }];
  const id = jira.addHistory('10000', { created: at(clock), author, items });
  return { issueId: '10000', actor: author, changelog: { id, items } };
}

beforeEach(() => {
  clock = 0;
  kv = new MemoryStore();
  jira = new FakeJira();
  // A fresh site: only Jira's own fields.
  jira.fields = [
    { id: 'summary', name: 'Summary' },
    { id: 'description', name: 'Description' },
  ];
  let n = 0;
  deps = {
    jira,
    records: createRecordStore(kv),
    config: createConfigStore(kv),
    now: () => at(clock),
    newId: () => `ev-${++n}`,
  };
});

describe('fresh site, no setup (T-1604)', () => {
  it('create → sign off from the panel → edit gives a stale sign-off', async () => {
    // (a) The issue is created: the trigger records v1 and remembers the project.
    jira.put(issue('Limit is 1000.'));
    const created = await recordRequirementChange(deps, { issueId: '10000', actor: 'judge' });
    expect(created.outcome).toBe('first-version');
    expect(await deps.config.getGlobal()).toMatchObject({ projectKeys: ['KAN'] });
    expect(await deps.config.getGlobal()).not.toHaveProperty('acFieldId');

    // The panel opens: not approved, with the Sign off button (QA by default).
    clock = 1;
    const status = await openIssue(deps, '10000');
    expect(status.version).toBe(1);
    const before = (await deps.records.load('KAN', '10000'))!;
    const view = panelView(before, 0, 'judge', [], { tourDone: true });
    expect(view.headline.state).toBe('not-approved');
    expect(view.headline.lines.join(' ')).not.toMatch(/QA Approved/);
    expect(view.signOff).toMatchObject({ label: copy.signOff.button, defaultRole: 'qa' });

    // (b) Sign off from the panel.
    clock = 2;
    const signed = await signOffVersion(deps, { issueId: '10000', accountId: 'judge', role: 'qa' });
    expect(signed.outcome).toBe('recorded');
    expect(headlineFor(signed.record).state).toBe('current');

    // (c) Edit again, within the quick-save window: still a new version, and the sign-off is stale.
    clock = 3;
    const changed = await recordRequirementChange(deps, edit('Limit is 500.'));
    expect(changed.outcome).toBe('new-version');
    expect(changed.record.versions.map((v) => v.v)).toEqual([1, 2]);
    expect(changed.record.evidence[0]).toMatchObject({ state: 'stale', staleCause: 'requirement' });
    expect(jira.properties.get('10000')).toMatchObject({ stale: 'true' });
    expect(headlineFor(changed.record).state).toBe('stale');
  });

  it('an issue from before the install is recorded on panel open, then tracked', async () => {
    jira.put(issue('Old text.'));
    jira.addHistory('10000', { created: at(-600), author: 'someone', items: [] });
    await openIssue(deps, '10000');
    await signOffVersion(deps, { issueId: '10000', accountId: 'judge', role: 'qa' });
    clock = 1;
    const changed = await recordRequirementChange(deps, edit('New text with another limit 5.'));
    expect(changed.outcome).toBe('new-version');
    expect(changed.record.evidence[0]?.state).toBe('stale');
  });

  it("uses the acceptance criteria field chosen in the project's settings", async () => {
    // The site has an AC field whose name is not recognised; the admin picks it in settings.
    jira.fields.push({ id: 'customfield_20000', name: 'Done criteria' });
    let ac = 'Rejects amounts over 1000';
    const get = jira.getIssue.bind(jira);
    jira.getIssue = async (id: string, field?: string) => {
      const data = await get(id);
      return {
        ...data,
        tracked: {
          ...data.tracked,
          acceptanceCriteria: field === 'customfield_20000' ? adf(ac) : undefined,
        },
      };
    };
    const project = await deps.config.getProject('KAN');
    await deps.config.setProject('KAN', { ...project, acFieldId: 'customfield_20000' });
    jira.put(issue('Limit is 1000.'));
    const first = await recordRequirementChange(deps, { issueId: '10000', actor: 'judge' });
    expect(first.record.versions[0]?.fields?.acceptanceCriteria).toMatch(/1000/);
    await signOffVersion(deps, { issueId: '10000', accountId: 'judge', role: 'qa' });

    clock = 1;
    ac = 'Rejects amounts over 500';
    const items = [{ field: 'Done criteria', fieldId: 'customfield_20000' }];
    const id = jira.addHistory('10000', { created: at(clock), author: 'judge', items });
    const changed = await recordRequirementChange(deps, {
      issueId: '10000',
      actor: 'judge',
      changelog: { id, items },
    });
    expect(changed.outcome).toBe('new-version');
    expect(changed.record.evidence[0]?.state).toBe('stale');
  });
});
