/** In-memory JiraIssuesPort for operation tests. */
import type { IssueHistory } from '../../core/evidence/history';
import type { IssuePropertySummary } from '../../core/types';
import type { CommentPart, JiraCommentsPort } from './comments';
import type { JiraFiltersPort, SavedFilter } from './filters';
import type { JiraTasksPort, NewTask } from './tasks';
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
    return structuredClone(issue);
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
  private next = 900;

  async createTask(task: NewTask): Promise<{ key: string }> {
    if (this.failOn && task.summary.includes(this.failOn)) throw new Error('Jira 400');
    const key = `${task.projectKey}-${++this.next}`;
    this.tasks.push({ ...structuredClone(task), key });
    return { key };
  }

  async linkRelates(fromKey: string, toKey: string): Promise<void> {
    this.links.push([fromKey, toKey]);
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
}
