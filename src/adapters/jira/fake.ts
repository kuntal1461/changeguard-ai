/** In-memory JiraIssuesPort for operation tests. */
import type { IssueHistory } from '../../core/evidence/history';
import type { IssuePropertySummary } from '../../core/types';
import type { CommentPart, JiraCommentsPort } from './comments';
import type { FieldInfo, IssueData, JiraIssuesPort } from './issues';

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

  async getChangelog(idOrKey: string): Promise<IssueHistory[]> {
    const id = this.issues.get(idOrKey)?.id ?? idOrKey;
    return structuredClone(this.histories.get(id) ?? []);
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
