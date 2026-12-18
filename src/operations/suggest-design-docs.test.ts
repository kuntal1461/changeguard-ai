/** T-1203: suggest design docs with CQL; the user confirms the link (idempotent). */
import { beforeEach, describe, expect, it } from 'vitest';
import { FakeConfluencePages, FakeDesignLinks } from '../adapters/confluence/fake';
import { FakeJira } from '../adapters/jira/fake';
import type { IssueData } from '../adapters/jira/issues';
import { pageGlobalId } from '../adapters/jira/remote-links';
import { createConfigStore } from '../adapters/storage/config';
import { createDesignStore } from '../adapters/storage/design-docs';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore } from '../adapters/storage/records';
import {
  getDesignDocs,
  linkDesignDoc,
  suggestDesignDocs,
  type DesignLinkDeps,
} from './suggest-design-docs';

const issue: IssueData = {
  id: '1',
  key: 'PAY-2',
  projectKey: 'PAY',
  status: 'In Progress',
  issueType: 'Story',
  tracked: { summary: 'UPI transaction limit', description: 'Limit is 1,00,000.' },
  fixVersions: [],
  links: [],
  subtasks: [],
};

let jira: FakeJira;
let pages: FakeConfluencePages;
let links: FakeDesignLinks;
let deps: DesignLinkDeps;

beforeEach(() => {
  const kv = new MemoryStore();
  jira = new FakeJira();
  jira.put(issue);
  pages = new FakeConfluencePages();
  links = new FakeDesignLinks();
  links.context = {
    summary: 'UPI transaction limit',
    components: ['Payments'],
    epic: { key: 'PAY-1', summary: 'Checkout' },
  };
  pages.put({
    pageId: '42',
    title: 'Payments limit design',
    version: 2,
    at: '2026-12-16T09:00:00Z',
    url: 'https://x.atlassian.net/wiki/spaces/PAY/pages/42',
    base: 'https://x.atlassian.net/wiki',
  });
  pages.hits = [
    { pageId: '7', title: 'Team lunch' },
    { pageId: '42', title: 'Payments limit design' },
  ];
  deps = {
    jira,
    records: createRecordStore(kv),
    config: createConfigStore(kv),
    now: () => '2026-12-16T10:00:00Z',
    newId: () => 'e1',
    log: () => {},
    design: { store: createDesignStore(kv), links, pages },
  };
});

describe('suggestDesignDocs', () => {
  it('searches by issue, epic, components and keywords and ranks design pages first', async () => {
    const r = await suggestDesignDocs(deps, '1');
    expect(pages.queries[0]).toBe(
      'type = page AND (text ~ "PAY-2" OR text ~ "PAY-1" OR title ~ "Payments" OR title ~ "transaction" OR title ~ "limit" OR title ~ "checkout") ORDER BY lastmodified DESC',
    );
    expect(r.outcome).toBe('ok');
    expect(r.suggestions.map((s) => s.pageId)).toEqual(['42', '7']);
  });

  it('leaves out pages already linked', async () => {
    links.add('1', { id: '1', globalId: pageGlobalId('42'), url: 'https://x/wiki/pages/42' });
    const r = await suggestDesignDocs(deps, '1');
    expect(r.suggestions.map((s) => s.pageId)).toEqual(['7']);
  });

  it('does not search with nothing to search for', async () => {
    jira.put({ ...issue, key: 'bad' });
    jira.issues.set('1', { ...issue, key: 'bad' });
    links.context = { summary: 'Fix it', components: [] };
    const r = await suggestDesignDocs(deps, '1');
    expect(r).toEqual({ outcome: 'nothing-to-search', suggestions: [] });
    expect(pages.queries).toEqual([]);
  });
});

describe('linkDesignDoc', () => {
  it('adds one remote link as the user, tracks the page, and is idempotent', async () => {
    const first = await linkDesignDoc(deps, {
      issueId: '1',
      pageId: '42',
      accountId: 'dev',
      confirm: true,
    });
    expect(first.outcome).toBe('linked');
    expect(links.created).toEqual([
      {
        issue: '1',
        link: {
          globalId: 'changeguard:confluence-page:42',
          url: 'https://x.atlassian.net/wiki/spaces/PAY/pages/42',
          title: 'Payments limit design',
          relationship: 'design doc',
        },
      },
    ]);
    expect(first.record.audit.at(-1)).toMatchObject({
      type: 'remediation',
      by: 'dev',
      detail: 'Design doc linked: Payments limit design',
    });
    const state = await getDesignDocs(deps, '1');
    expect(state.docs.map((d) => [d.ref, d.versions.at(-1)?.version])).toEqual([['42', 2]]);

    const second = await linkDesignDoc(deps, {
      issueId: '1',
      pageId: '42',
      accountId: 'dev',
      confirm: true,
    });
    expect(second.outcome).toBe('already-linked');
    expect(links.created).toHaveLength(1);
  });

  it('refuses a page the user cannot see, a bad id, or no confirmation', async () => {
    await expect(
      linkDesignDoc(deps, { issueId: '1', pageId: '99', accountId: 'dev', confirm: true }),
    ).rejects.toThrow(/not found/);
    await expect(
      linkDesignDoc(deps, { issueId: '1', pageId: '1 OR 1', accountId: 'dev', confirm: true }),
    ).rejects.toThrow(/Bad page id/);
    await expect(
      linkDesignDoc(deps, {
        issueId: '1',
        pageId: '42',
        accountId: 'dev',
        confirm: false as unknown as true,
      }),
    ).rejects.toThrow(/confirmation/);
    expect(links.created).toEqual([]);
  });
});
