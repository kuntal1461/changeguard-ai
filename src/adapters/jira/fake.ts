/** In-memory JiraIssuesPort for operation tests. */
import type { IssueHistory } from '../../core/evidence/history';
import type { IssuePropertySummary } from '../../core/types';
import type { CommentPart, JiraCommentsPort } from './comments';
import type { JiraFiltersPort, SavedFilter } from './filters';
import type { JiraTasksPort, NewTask } from './tasks';
import {
  demoAdf,
  type DemoText,
  type IssueTypeInfo,
  type JiraDemoPort,
  type LinkTypeInfo,
  type NewDemoIssue,
} from './demo-issues';
import type { ChangelogRead, FieldInfo, IssueData, JiraIssuesPort } from './issues';

/** The in-memory search port lives next to its adapter; re-exported so fakes come from one place. */
export { FakeJiraSearch } from './search';

export class FakeJira implements JiraIssuesPort {
  readonly issues = new Map<string, IssueData>();
  readonly properties = new Map<string, IssuePropertySummary>();
  fields: FieldInfo[] = [{ id: 'customfield_10050', name: 'Acceptance Criteria' }];
  propertyWrites = 0;
  /** Change history per issue id, oldest first. */
  readonly histories = new Map<string, IssueHistory[]>();
  private historyId = 0;

  /** Append a history entry (as Jira would) and return its id. */
  addHistory(issueId: string, entry: Omit<IssueHistory, 'id'>): string {
    const id = String(++this.historyId);
    this.histories.set(issueId, [...(this.histories.get(issueId) ?? []), { id, ...entry }]);
    return id;
  }

  async getChangelog(idOrKey: string, _after?: string): Promise<ChangelogRead> {
    const id = this.issues.get(idOrKey)?.id ?? idOrKey;
    const histories = structuredClone(this.histories.get(id) ?? []);
    return { histories, fromStart: true, complete: true };
  }

  put(issue: IssueData): void {
    this.issues.set(issue.id, issue);
    this.issues.set(issue.key, issue);
  }

  async getIssue(idOrKey: string): Promise<IssueData> {
    const issue = this.issues.get(idOrKey);
    if (!issue) throw new Error(`No issue ${idOrKey}`);
    return structuredClone({
      ...issue,
      changeguardProperty: this.properties.get(issue.id) ?? null,
    });
  }

  async getFields(): Promise<FieldInfo[]> {
    return this.fields;
  }

  async setProperty(idOrKey: string, value: IssuePropertySummary): Promise<void> {
    this.propertyWrites++;
    this.properties.set(idOrKey, structuredClone(value));
  }
}

/** In-memory JiraCommentsPort for operation tests. */
export class FakeJiraComments implements JiraCommentsPort {
  readonly comments: Array<{ issue: string; paragraphs: CommentPart[][] }> = [];

  async addComment(idOrKey: string, paragraphs: CommentPart[][]): Promise<{ id: string }> {
    this.comments.push({ issue: idOrKey, paragraphs: structuredClone(paragraphs) });
    return { id: String(this.comments.length) };
  }
}

/** In-memory JiraTasksPort: tasks get keys `{project}-901`, `-902` …; `failOn` makes one fail. */
export class FakeJiraTasks implements JiraTasksPort {
  readonly tasks: Array<NewTask & { key: string }> = [];
  readonly links: Array<[string, string]> = [];
  failOn?: string;
  failLinkTo?: string;
  private next = 900;

  async createTask(task: NewTask): Promise<{ key: string }> {
    if (this.failOn && task.summary.includes(this.failOn)) throw new Error('Jira 400');
    const key = `${task.projectKey}-${++this.next}`;
    this.tasks.push({ ...structuredClone(task), key });
    return { key };
  }

  async linkRelates(fromKey: string, toKey: string): Promise<void> {
    if (this.failLinkTo === toKey) throw new Error('Jira 400');
    if (!this.links.some(([from, to]) => from === fromKey && to === toKey)) {
      this.links.push([fromKey, toKey]);
    }
  }
}

/** In-memory JiraFiltersPort (one user's filters). */
export class FakeJiraFilters implements JiraFiltersPort {
  readonly filters: SavedFilter[] = [];

  async myFilters(): Promise<SavedFilter[]> {
    return structuredClone(this.filters);
  }

  async createFilter(f: { name: string; jql: string; description: string }): Promise<SavedFilter> {
    const saved = { id: String(10000 + this.filters.length), name: f.name, jql: f.jql };
    this.filters.push(saved);
    return { ...saved };
  }

  async updateFilter(
    id: string,
    f: { name: string; jql: string; description: string },
  ): Promise<SavedFilter> {
    const saved = this.filters.find((filter) => filter.id === id);
    if (!saved) throw new Error(`No filter ${id}`);
    Object.assign(saved, { name: f.name, jql: f.jql });
    return { ...saved };
  }
}

/**
 * In-memory JiraDemoPort (T-1602): created issues land in `jira` (keys `{project}-1`, `-2` …),
 * so the operations read them back like Jira would. `acFails` makes the AC field refuse writes.
 */
export class FakeJiraDemo implements JiraDemoPort {
  readonly created: Array<NewDemoIssue & { key: string }> = [];
  readonly linked: Array<[string, string, string]> = [];
  types: IssueTypeInfo[] = [
    { name: 'Epic', subtask: false, level: 1 },
    { name: 'Story', subtask: false, level: 0 },
    { name: 'Task', subtask: false, level: 0 },
    { name: 'Test', subtask: false, level: 0 },
    { name: 'Subtask', subtask: true, level: -1 },
  ];
  links: LinkTypeInfo[] = [
    { name: 'Relates', inward: 'relates to', outward: 'relates to' },
    { name: 'Tests', inward: 'is tested by', outward: 'tests' },
  ];
  acFails = false;
  writes = 0;
  private next = 0;

  constructor(private readonly jira: FakeJira) {}

  async issueTypes(): Promise<IssueTypeInfo[]> {
    return structuredClone(this.types);
  }

  async linkTypes(): Promise<LinkTypeInfo[]> {
    return structuredClone(this.links);
  }

  async findIssue(
    projectKey: string,
    label: string,
    summary: string,
  ): Promise<{ id: string; key: string } | undefined> {
    const hit = this.created.find(
      (c) => c.projectKey === projectKey && c.labels.includes(label) && c.summary === summary,
    );
    return hit ? { id: this.jira.issues.get(hit.key)!.id, key: hit.key } : undefined;
  }

  async createIssue(issue: NewDemoIssue): Promise<{ id: string; key: string }> {
    this.writes++;
    const n = ++this.next;
    const key = `${issue.projectKey}-${n}`;
    const id = String(20000 + n);
    this.created.push({ ...structuredClone(issue), key });
    this.jira.put({
      id,
      key,
      projectKey: issue.projectKey,
      status: 'To Do',
      issueType: issue.issueType,
      tracked: {
        summary: issue.summary,
        description: demoAdf(issue.description),
        labels: issue.labels,
      },
      fixVersions: [],
      links: [],
      subtasks: [],
    });
    return { id, key };
  }

  private edit(idOrKey: string, change: (issue: IssueData) => IssueData): void {
    this.writes++;
    const issue = this.jira.issues.get(idOrKey);
    if (!issue) throw new Error(`No issue ${idOrKey}`);
    this.jira.put(change(structuredClone(issue)));
  }

  async setDescription(idOrKey: string, text: DemoText): Promise<void> {
    this.edit(idOrKey, (i) => ({ ...i, tracked: { ...i.tracked, description: demoAdf(text) } }));
  }

  async setRichField(idOrKey: string, _fieldId: string, text: DemoText): Promise<void> {
    if (this.acFails) throw new Error('Jira 400: field not on screen');
    this.edit(idOrKey, (i) => ({
      ...i,
      tracked: { ...i.tracked, acceptanceCriteria: demoAdf(text) },
    }));
  }

  async link(typeName: string, fromKey: string, toKey: string): Promise<void> {
    const type = this.links.find((l) => l.name === typeName);
    if (!type) throw new Error(`No link type ${typeName}`);
    this.linked.push([typeName, fromKey, toKey]);
    const other = (key: string) => this.jira.issues.get(key)!;
    // fromKey is the inward issue: seen from toKey it reads "inward"; from fromKey "outward".
    this.edit(toKey, (i) => ({
      ...i,
      links: [
        ...i.links,
        { key: fromKey, issueType: other(fromKey).issueType, relation: type.inward },
      ],
    }));
    this.edit(fromKey, (i) => ({
      ...i,
      links: [
        ...i.links,
        { key: toKey, issueType: other(toKey).issueType, relation: type.outward },
      ],
    }));
  }
}
