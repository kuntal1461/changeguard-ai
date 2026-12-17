/** Jira Cloud REST v3 executor for the seed plan. All writes are idempotent or recorded. */
import type { Http } from './http.ts';
import {
  DEMO_LABEL,
  ISSUES,
  PLACEHOLDER_LABEL,
  PROJECT_KEY,
  SEED_PROPERTY,
  batches,
  issueNumber,
  placeholdersNeeded,
  relationFromSide,
  toAdf,
  toAdfList,
  type DemoIssue,
  type DemoLink,
  type IssueType,
} from './plan.ts';

export type Log = (line: string) => void;
export type Outcome = 'done' | 'skipped';

interface IssueTypeMeta {
  id: string;
  name: string;
  subtask: boolean;
}

const REQUIRED_STATUSES = ['In Progress', 'In QA', 'QA Approved'];
const AC_FIELD_NAMES = ['acceptance criteria', 'acceptance criterion'];

export class JiraSeeder {
  private projectId = '';
  private types: IssueTypeMeta[] = [];
  private acFieldId: string | undefined;
  private versionId: string | undefined;
  /** Plan key → actual key (differs only when the counter was already past the plan number). */
  private readonly keys = new Map<string, string>();
  /** Summary → key of demo issues already on the site. */
  private existing = new Map<string, string>();
  /** The number the next created issue gets, once known. */
  private nextNumber: number | undefined;

  private readonly http: Http;
  private readonly log: Log;

  constructor(http: Http, log: Log) {
    this.http = http;
    this.log = log;
  }

  key(planKey: string): string {
    return this.keys.get(planKey) ?? planKey;
  }

  /** Read-only checks. Returns problems that would stop or change the seed. */
  async preflight(): Promise<{ errors: string[]; warnings: string[] }> {
    const errors: string[] = [];
    const warnings: string[] = [];
    const project = await this.http<{ id: string }>('GET', `/rest/api/3/project/${PROJECT_KEY}`, {
      allow: [404],
    });
    if (project.status === 404) {
      errors.push(
        `Jira project ${PROJECT_KEY} not found (create it as a company-managed Scrum project).`,
      );
      return { errors, warnings };
    }
    this.projectId = project.body.id;

    const meta = await this.http<{ issueTypes?: IssueTypeMeta[]; values?: IssueTypeMeta[] }>(
      'GET',
      `/rest/api/3/issue/createmeta/${PROJECT_KEY}/issuetypes?maxResults=100`,
    );
    this.types = (meta.body.issueTypes ?? meta.body.values ?? []).map((t) => ({
      id: String(t.id),
      name: t.name,
      subtask: Boolean(t.subtask),
    }));
    for (const t of ['Epic', 'Story', 'Task'] as const)
      if (!this.findType(t, false))
        errors.push(`Issue type "${t}" is not available in ${PROJECT_KEY}.`);
    if (!this.types.some((t) => t.subtask))
      errors.push(`No sub-task issue type in ${PROJECT_KEY}.`);
    if (!this.findType('Test', false))
      warnings.push(
        'Issue type "Test" is missing: test issues are created as Task (still counted through the "tests" link).',
      );

    const fields = await this.http<Array<{ id: string; name: string }>>('GET', '/rest/api/3/field');
    this.acFieldId = fields.body.find((f) =>
      AC_FIELD_NAMES.includes(f.name.trim().toLowerCase()),
    )?.id;
    if (!this.acFieldId)
      warnings.push(
        'No "Acceptance Criteria" field: PAY-102 is created without acceptance criteria.',
      );

    const statuses = await this.http<Array<{ statuses: Array<{ name: string }> }>>(
      'GET',
      `/rest/api/3/project/${PROJECT_KEY}/statuses`,
    );
    const names = new Set(
      statuses.body.flatMap((t) => t.statuses.map((s) => s.name.toLowerCase())),
    );
    for (const s of REQUIRED_STATUSES)
      if (!names.has(s.toLowerCase()))
        errors.push(`Status "${s}" is missing from the ${PROJECT_KEY} workflow.`);

    const linkTypes = await this.linkTypes();
    if (!linkTypes.some((t) => t.name.toLowerCase() === 'blocks'))
      errors.push('Issue link type "Blocks" is missing.');
    if (!linkTypes.some((t) => t.name.toLowerCase() === 'tests'))
      warnings.push('Issue link type "Tests" is missing: --apply creates it (needs Jira admin).');

    const perms = await this.http<{ permissions: Record<string, { havePermission: boolean }> }>(
      'GET',
      `/rest/api/3/mypermissions?projectKey=${PROJECT_KEY}&permissions=CREATE_ISSUES,EDIT_ISSUES,DELETE_ISSUES,TRANSITION_ISSUES,LINK_ISSUES,ADD_COMMENTS`,
    );
    for (const [name, p] of Object.entries(perms.body.permissions))
      if (!p.havePermission) errors.push(`Missing Jira permission ${name} in ${PROJECT_KEY}.`);

    await this.loadExisting();
    const highest = await this.highestVisibleNumber();
    if (highest !== undefined && highest >= 100 && this.existing.size === 0)
      warnings.push(
        `${PROJECT_KEY}-${highest} already exists: new demo issues cannot land on ${PROJECT_KEY}-100…140.`,
      );
    return { errors, warnings };
  }

  private findType(name: IssueType, subtask: boolean): IssueTypeMeta | undefined {
    if (subtask) return this.types.find((t) => t.subtask);
    return this.types.find((t) => !t.subtask && t.name.toLowerCase() === name.toLowerCase());
  }

  private typeFor(name: IssueType): IssueTypeMeta {
    const t =
      name === 'Sub-task'
        ? this.findType(name, true)
        : (this.findType(name, false) ??
          (name === 'Test' ? this.findType('Task', false) : undefined));
    if (!t) throw new Error(`Issue type ${name} is not available in ${PROJECT_KEY}`);
    return t;
  }

  private async linkTypes() {
    const res = await this.http<{
      issueLinkTypes: Array<{ name: string; inward: string; outward: string }>;
    }>('GET', '/rest/api/3/issueLinkType');
    return res.body.issueLinkTypes;
  }

  private async search(jql: string, fields: string[]) {
    const res = await this.http<{
      issues: Array<{ key: string; fields: Record<string, unknown> }>;
    }>('POST', '/rest/api/3/search/jql', { json: { jql, fields, maxResults: 100 } });
    return res.body.issues ?? [];
  }

  private async loadExisting() {
    const issues = await this.search(`project = ${PROJECT_KEY} AND labels = "${DEMO_LABEL}"`, [
      'summary',
    ]);
    this.existing = new Map(issues.map((i) => [String(i.fields.summary), i.key]));
    for (const issue of ISSUES) {
      const key = this.existing.get(issue.summary);
      if (key) this.keys.set(issue.key, key);
    }
  }

  private async highestVisibleNumber(): Promise<number | undefined> {
    const [top] = await this.search(`project = ${PROJECT_KEY} ORDER BY key DESC`, ['summary']);
    return top ? issueNumber(top.key) : undefined;
  }

  /** Deletes placeholders left behind by an interrupted run. */
  async cleanUpPlaceholders(): Promise<void> {
    const left = await this.search(`project = ${PROJECT_KEY} AND labels = "${PLACEHOLDER_LABEL}"`, [
      'summary',
    ]);
    for (const i of left) await this.http('DELETE', `/rest/api/3/issue/${i.key}`);
    if (left.length) this.log(`  deleted ${left.length} leftover placeholder issue(s)`);
  }

  async ensureVersion(name: string): Promise<Outcome> {
    const res = await this.http<Array<{ id: string; name: string }>>(
      'GET',
      `/rest/api/3/project/${PROJECT_KEY}/versions`,
    );
    const found = res.body.find((v) => v.name === name);
    if (found) {
      this.versionId = found.id;
      return 'skipped';
    }
    const created = await this.http<{ id: string }>('POST', '/rest/api/3/version', {
      json: { name, projectId: Number(this.projectId), released: false },
    });
    this.versionId = created.body.id;
    return 'done';
  }

  async ensureLinkType(name: string, inward: string, outward: string): Promise<Outcome> {
    if ((await this.linkTypes()).some((t) => t.name.toLowerCase() === name.toLowerCase()))
      return 'skipped';
    await this.http('POST', '/rest/api/3/issueLinkType', { json: { name, inward, outward } });
    return 'done';
  }

  private placeholderFields() {
    return {
      project: { id: this.projectId },
      issuetype: { id: this.typeFor('Task').id },
      summary: 'ChangeGuard demo placeholder (deleted by the seed script)',
      labels: [PLACEHOLDER_LABEL],
    };
  }

  /** Creates and deletes placeholders so the next created issue gets `target`. */
  private async advanceTo(target: number): Promise<void> {
    if (this.nextNumber === undefined) {
      // One probe tells us where the project's key counter is.
      const res = await this.http<{ key: string }>('POST', '/rest/api/3/issue', {
        json: { fields: this.placeholderFields() },
      });
      await this.http('DELETE', `/rest/api/3/issue/${res.body.key}`);
      this.nextNumber = issueNumber(res.body.key) + 1;
    }
    const needed = placeholdersNeeded(this.nextNumber, target);
    if (needed === 0) return;
    this.log(
      `  advancing the ${PROJECT_KEY} key counter: ${needed} placeholder issue(s), created then deleted`,
    );
    for (const size of batches(needed, 50)) {
      const res = await this.http<{ issues: Array<{ key: string }>; errors?: unknown[] }>(
        'POST',
        '/rest/api/3/issue/bulk',
        {
          json: {
            issueUpdates: Array.from({ length: size }, () => ({
              fields: this.placeholderFields(),
            })),
          },
        },
      );
      const keys = res.body.issues.map((i) => i.key);
      if (keys.length !== size)
        throw new Error(`Bulk create made ${keys.length} of ${size} placeholders`);
      for (const k of keys) await this.http('DELETE', `/rest/api/3/issue/${k}`);
      this.nextNumber = Math.max(...keys.map(issueNumber)) + 1;
    }
  }

  async ensureIssue(issue: DemoIssue): Promise<Outcome> {
    const found = this.existing.get(issue.summary);
    if (found) {
      this.keys.set(issue.key, found);
      if (found !== issue.key) this.log(`  note: exists as ${found}, not ${issue.key}`);
      return 'skipped';
    }
    const target = issueNumber(issue.key);
    await this.advanceTo(target);
    if (this.nextNumber !== undefined && this.nextNumber > target)
      this.log(`  warning: the key counter is past ${issue.key}; this issue gets a later key`);

    const type = this.typeFor(issue.type);
    const fields: Record<string, unknown> = {
      project: { id: this.projectId },
      issuetype: { id: type.id },
      summary: issue.summary,
      description: toAdf(issue.description),
      labels: [DEMO_LABEL],
    };
    if (issue.parent) fields.parent = { key: this.key(issue.parent) };
    if (issue.fixVersion && this.versionId) fields.fixVersions = [{ id: this.versionId }];
    if (issue.acceptanceCriteria && this.acFieldId)
      fields[this.acFieldId] = toAdfList(issue.acceptanceCriteria);

    const res = await this.http<{ key: string }>('POST', '/rest/api/3/issue', { json: { fields } });
    this.keys.set(issue.key, res.body.key);
    this.existing.set(issue.summary, res.body.key);
    this.nextNumber = issueNumber(res.body.key) + 1;
    if (res.body.key !== issue.key)
      this.log(`  warning: created as ${res.body.key}, not ${issue.key}`);
    return 'done';
  }

  private async linksOf(key: string) {
    const res = await this.http<{
      fields: {
        issuelinks: Array<{
          id: string;
          type?: { name?: string; inward?: string; outward?: string };
          inwardIssue?: { key: string };
          outwardIssue?: { key: string };
        }>;
      };
    }>('GET', `/rest/api/3/issue/${key}?fields=issuelinks`);
    return res.body.fields.issuelinks ?? [];
  }

  private async hasLink(link: DemoLink, from: string, to: string): Promise<boolean> {
    return (await this.linksOf(from)).some((l) => {
      const side = relationFromSide(l);
      return side?.key === to && side.relation.toLowerCase() === link.relation;
    });
  }

  /** Creates "from <relation> to", then reads it back and swaps the direction if Jira stored it reversed. */
  async ensureLink(link: DemoLink): Promise<Outcome> {
    const from = this.key(link.from);
    const to = this.key(link.to);
    if (await this.hasLink(link, from, to)) return 'skipped';
    const create = (inward: string, outward: string) =>
      this.http('POST', '/rest/api/3/issueLink', {
        json: {
          type: { name: link.type },
          inwardIssue: { key: inward },
          outwardIssue: { key: outward },
        },
      });
    await create(from, to);
    if (await this.hasLink(link, from, to)) return 'done';
    const wrong = (await this.linksOf(from)).find(
      (l) =>
        relationFromSide(l)?.key === to && l.type?.name?.toLowerCase() === link.type.toLowerCase(),
    );
    if (wrong) await this.http('DELETE', `/rest/api/3/issueLink/${wrong.id}`);
    await create(to, from);
    if (!(await this.hasLink(link, from, to)))
      this.log(
        `  warning: could not confirm "${from} ${link.relation} ${to}"; check the link in Jira`,
      );
    return 'done';
  }

  // ---- one-time steps, recorded in the issue property ----------------------------------

  private async doneSteps(key: string): Promise<string[]> {
    const res = await this.http<{ value?: { done?: string[] } }>(
      'GET',
      `/rest/api/3/issue/${key}/properties/${SEED_PROPERTY}`,
      { allow: [404] },
    );
    return res.status === 404 ? [] : (res.body.value?.done ?? []);
  }

  /** Runs `action` once per issue and step id. */
  async once(
    planKey: string,
    stepId: string,
    action: (key: string) => Promise<void>,
  ): Promise<Outcome> {
    const key = this.key(planKey);
    const done = await this.doneSteps(key);
    if (done.includes(stepId)) return 'skipped';
    await action(key);
    await this.http('PUT', `/rest/api/3/issue/${key}/properties/${SEED_PROPERTY}`, {
      json: { done: [...done, stepId] },
    });
    return 'done';
  }

  async transition(key: string, to: string): Promise<void> {
    const issue = await this.http<{ fields: { status: { name: string } } }>(
      'GET',
      `/rest/api/3/issue/${key}?fields=status`,
    );
    if (issue.body.fields.status.name.toLowerCase() === to.toLowerCase()) return;
    const res = await this.http<{ transitions: Array<{ id: string; to: { name: string } }> }>(
      'GET',
      `/rest/api/3/issue/${key}/transitions`,
    );
    const t = res.body.transitions.find((x) => x.to.name.toLowerCase() === to.toLowerCase());
    if (!t)
      throw new Error(`${key}: no transition to "${to}" from "${issue.body.fields.status.name}"`);
    await this.http('POST', `/rest/api/3/issue/${key}/transitions`, {
      json: { transition: { id: t.id } },
    });
  }

  async editDescription(key: string, text: string): Promise<void> {
    await this.http('PUT', `/rest/api/3/issue/${key}`, {
      json: { fields: { description: toAdf(text) } },
    });
  }

  async comment(key: string, text: string): Promise<void> {
    await this.http('POST', `/rest/api/3/issue/${key}/comment`, { json: { body: toAdf(text) } });
  }

  /** Remote links are upserted by globalId, so this is idempotent. */
  async remoteLink(
    planKey: string,
    page: { id: string; url: string; title: string },
    relationship: string,
  ): Promise<Outcome> {
    const key = this.key(planKey);
    const res = await this.http<{ id: number; self: string }>(
      'POST',
      `/rest/api/3/issue/${key}/remotelink`,
      {
        json: {
          globalId: `changeguard-demo:confluence-page:${page.id}`,
          relationship,
          object: { url: page.url, title: page.title },
        },
      },
    );
    return res.status === 201 ? 'done' : 'skipped';
  }
}
