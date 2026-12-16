/** In-memory JiraIssuesPort for operation tests. */
import type { IssuePropertySummary } from '../../core/types';
import type { FieldInfo, IssueData, JiraIssuesPort } from './issues';

export class FakeJira implements JiraIssuesPort {
  readonly issues = new Map<string, IssueData>();
  readonly properties = new Map<string, IssuePropertySummary>();
  fields: FieldInfo[] = [{ id: 'customfield_10050', name: 'Acceptance Criteria' }];
  propertyWrites = 0;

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
