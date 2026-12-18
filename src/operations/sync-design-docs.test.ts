/** T-1201 / T-1202: design docs are tracked, and editing the design page turns QA amber. */
import { beforeEach, describe, expect, it } from 'vitest';
import { FakeConfluencePages, FakeDesignLinks } from '../adapters/confluence/fake';
import { FakeJira } from '../adapters/jira/fake';
import type { IssueData } from '../adapters/jira/issues';
import { createConfigStore } from '../adapters/storage/config';
import { createDesignStore } from '../adapters/storage/design-docs';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore } from '../adapters/storage/records';
import type { CodeEvent } from '../core/types';
import type { TrackingDeps } from './deps';
import { openIssue } from './open-issue';
import { signOffVersion } from './sign-off-version';
import { syncDesignDocs } from './sync-design-docs';

const issue: IssueData = {
  id: '1',
  key: 'PAY-2',
  projectKey: 'PAY',
  status: 'In QA',
  issueType: 'Story',
  tracked: { summary: 'UPI limit', description: 'Maximum transaction amount is 1,00,000.' },
  fixVersions: [],
  links: [],
  subtasks: [],
};

let jira: FakeJira;
let pages: FakeConfluencePages;
let links: FakeDesignLinks;
let deps: TrackingDeps;
let now: string;
let ids: number;

beforeEach(() => {
  now = '2026-12-16T10:00:00Z';
  ids = 0;
  const kv = new MemoryStore();
  jira = new FakeJira();
  jira.put(issue);
  pages = new FakeConfluencePages();
  links = new FakeDesignLinks();
  pages.put({
    pageId: '42',
    title: 'Limits design',
    version: 3,
    at: '2026-12-16T09:00:00Z',
    base: 'https://x.atlassian.net/wiki',
    url: 'https://x.atlassian.net/wiki/spaces/PAY/pages/42',
  });
  links.add('1', {
    id: '9',
    url: 'https://x.atlassian.net/wiki/spaces/PAY/pages/42/Limits+design',
    title: 'Limits design',
  });
  deps = {
    jira,
    records: createRecordStore(kv),
    config: createConfigStore(kv),
    now: () => now,
    newId: () => `e${++ids}`,
    log: () => {},
    design: { store: createDesignStore(kv), links, pages },
  };
});

describe('syncDesignDocs (T-1201)', () => {
  it('tracks linked Confluence pages with their version and repo design files with commits', async () => {
    const events: CodeEvent[] = [
      {
        at: '2026-12-16T09:30:00Z',
        type: 'push',
        sha: 'abc1234def',
        files: ['design/limits.puml', 'src/Limit.java'],
        class: 'material',
        highRisk: false,
      },
    ];
    const { docs, changed } = await syncDesignDocs(deps, '1', events);
    expect(changed).toBe(true);
    expect(docs).toEqual([
      {
        ref: '42',
        kind: 'page',
        title: 'Limits design',
        url: 'https://x.atlassian.net/wiki/spaces/PAY/pages/42',
        base: 'https://x.atlassian.net/wiki',
        versions: [{ version: 3, at: '2026-12-16T09:00:00Z' }],
      },
      {
        ref: 'file:design/limits.puml',
        kind: 'file',
        title: 'design/limits.puml',
        versions: [{ version: 1, at: '2026-12-16T09:30:00Z', sha: 'abc1234def' }],
      },
    ]);
    expect((await syncDesignDocs(deps, '1', events)).changed).toBe(false);
  });

  it('keeps the stored pages when Jira links cannot be read', async () => {
    await syncDesignDocs(deps, '1', []);
    links.list = async () => {
      throw new Error('Jira 500');
    };
    const { docs, changed } = await syncDesignDocs(deps, '1', []);
    expect(changed).toBe(false);
    expect(docs.map((d) => d.ref)).toEqual(['42']);
  });
});

describe('design drift through the panel (T-1202 Done when)', () => {
  it('editing the design page after QA signed off turns QA amber with R16', async () => {
    await openIssue(deps, '1');
    now = '2026-12-16T11:00:00Z';
    await signOffVersion(deps, { issueId: '1', accountId: 'qa', role: 'qa' });

    now = '2026-12-16T12:05:00Z';
    pages.edit('42', '2026-12-16T12:00:00Z');
    const status = await openIssue(deps, '1');

    expect(status.signOffs).toEqual([{ role: 'QA', version: 1, state: 'possibly-stale' }]);
    expect(status.rules.find((r) => r.id === 'R16')?.reason).toBe(
      '"Limits design" changed (v3 → v4) after QA sign-off',
    );
    const record = await deps.records.load('PAY', '1');
    expect(record?.assessment?.drift).toEqual(['design']);
  });

  it('a design review binds the page version and goes stale when the page changes', async () => {
    await openIssue(deps, '1');
    now = '2026-12-16T11:00:00Z';
    const { record } = await signOffVersion(deps, {
      issueId: '1',
      accountId: 'architect',
      role: 'design-review',
    });
    expect(record.evidence[0]).toMatchObject({
      kind: 'design-review',
      designDoc: { pageId: '42', version: 3 },
      state: 'valid',
    });

    pages.edit('42', '2026-12-16T12:00:00Z');
    const status = await openIssue(deps, '1');
    expect(status.signOffs).toEqual([{ role: 'Design', version: 1, state: 'stale' }]);
    expect(status.staleRoles).toEqual(['Design']);
  });

  it('does not re-assess on open when nothing changed', async () => {
    await openIssue(deps, '1');
    const before = await deps.records.load('PAY', '1');
    now = '2026-12-16T13:00:00Z';
    await openIssue(deps, '1');
    expect((await deps.records.load('PAY', '1'))?.assessment?.computedAt).toBe(
      before?.assessment?.computedAt,
    );
  });
});
