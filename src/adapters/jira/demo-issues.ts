/**
 * Jira writes for the in-app demo data (T-1602): read the project's issue types and the site's
 * link types, create issues, change a description or a field, link two issues. Always written as
 * the user (asUser), so Jira checks they may create and edit issues. Uses the existing
 * read:jira-work and write:jira-work scopes (no project or link-type admin scopes: the demo uses
 * the issue types and link types the site already has).
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';
import { jqlString } from './search';

export interface IssueTypeInfo {
  name: string;
  subtask: boolean;
  /** Jira's hierarchy level: 1 = epic, 0 = standard, -1 = sub-task. */
  level?: number;
}

export interface LinkTypeInfo {
  name: string;
  inward: string;
  outward: string;
}

/** Description body: paragraphs, then an optional bullet list. */
export interface DemoText {
  paragraphs: string[];
  bullets?: string[];
}

export interface NewDemoIssue {
  projectKey: string;
  issueType: string;
  summary: string;
  description: DemoText;
  labels: string[];
}

export interface JiraDemoPort {
  issueTypes(projectKey: string): Promise<IssueTypeInfo[]>;
  linkTypes(): Promise<LinkTypeInfo[]>;
  /**
   * An issue in the project with this label and exactly this summary, if any (a run that
   * crashed after creating it but before remembering it). Search results can lag a few seconds.
   */
  findIssue(
    projectKey: string,
    label: string,
    summary: string,
  ): Promise<{ id: string; key: string } | undefined>;
  createIssue(issue: NewDemoIssue): Promise<{ id: string; key: string }>;
  setDescription(idOrKey: string, text: DemoText): Promise<void>;
  /** Sets a rich-text field (e.g. Acceptance Criteria). Throws when Jira refuses it. */
  setRichField(idOrKey: string, fieldId: string, text: DemoText): Promise<void>;
  /** Links two issues with link type `typeName` (`fromKey` as the inward issue, like tasks.ts). */
  link(typeName: string, fromKey: string, toKey: string): Promise<void>;
}

/** DemoText → Atlassian Document Format. Exported for tests. */
export function demoAdf(text: DemoText) {
  const content: unknown[] = text.paragraphs
    .filter((p) => p.length > 0)
    .map((p) => ({ type: 'paragraph', content: [{ type: 'text', text: p }] }));
  if (text.bullets?.length)
    content.push({
      type: 'bulletList',
      content: text.bullets.map((b) => ({
        type: 'listItem',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: b }] }],
      })),
    });
  return { type: 'doc', version: 1, content };
}

/** The create-issue body. Exported for tests. */
export const demoIssueBody = (issue: NewDemoIssue) => ({
  fields: {
    project: { key: issue.projectKey },
    issuetype: { name: issue.issueType },
    summary: issue.summary.slice(0, 250),
    description: demoAdf(issue.description),
    labels: issue.labels,
  },
});

/**
 * JQL for an earlier demo issue. The text search term keeps letters, digits and spaces only (no
 * search syntax); callers compare the summary exactly. Exported for tests.
 */
export function findDemoJql(projectKey: string, label: string, summary: string): string {
  const words = summary.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return `project = ${jqlString(projectKey)} AND labels = ${jqlString(label)} AND summary ~ ${jqlString(words)}`;
}

interface RawProject {
  issueTypes?: Array<{ name?: string; subtask?: boolean; hierarchyLevel?: number }>;
}

export function createJiraDemo(jira: JiraRequester): JiraDemoPort {
  return {
    async issueTypes(projectKey) {
      const raw = await jira.json<RawProject>(route`/rest/api/3/project/${projectKey}`);
      return (raw.issueTypes ?? []).map((t) => ({
        name: t.name ?? '',
        subtask: Boolean(t.subtask),
        ...(typeof t.hierarchyLevel === 'number' ? { level: t.hierarchyLevel } : {}),
      }));
    },
    async linkTypes() {
      const raw = await jira.json<{ issueLinkTypes?: LinkTypeInfo[] }>(
        route`/rest/api/3/issueLinkType`,
      );
      return raw.issueLinkTypes ?? [];
    },
    async findIssue(projectKey, label, summary) {
      const page = await jira.json<{
        issues?: Array<{ id?: string; key?: string; fields?: { summary?: string } }>;
      }>(route`/rest/api/3/search/jql`, {
        method: 'POST',
        body: {
          jql: findDemoJql(projectKey, label, summary),
          fields: ['summary'],
          maxResults: 20,
        },
      });
      const want = summary.slice(0, 250);
      const hit = (page.issues ?? []).find((i) => i.fields?.summary === want && i.id && i.key);
      return hit ? { id: String(hit.id), key: String(hit.key) } : undefined;
    },
    async createIssue(issue) {
      const res = await jira.json<{ id: string; key: string }>(route`/rest/api/3/issue`, {
        method: 'POST',
        body: demoIssueBody(issue),
      });
      return { id: String(res.id), key: String(res.key) };
    },
    setDescription: (idOrKey, text) =>
      jira.send(route`/rest/api/3/issue/${idOrKey}`, {
        method: 'PUT',
        body: { fields: { description: demoAdf(text) } },
      }),
    setRichField: (idOrKey, fieldId, text) =>
      jira.send(route`/rest/api/3/issue/${idOrKey}`, {
        method: 'PUT',
        body: { fields: { [fieldId]: demoAdf(text) } },
      }),
    link: (typeName, fromKey, toKey) =>
      jira.send(route`/rest/api/3/issueLink`, {
        method: 'POST',
        body: {
          type: { name: typeName },
          inwardIssue: { key: fromKey },
          outwardIssue: { key: toKey },
        },
      }),
  };
}
