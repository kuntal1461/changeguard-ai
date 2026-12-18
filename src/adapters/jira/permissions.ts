/**
 * Is the caller a project admin? One Jira call (`mypermissions`) made as the viewing user, so
 * the settings resolver can refuse non-admins on the server, not only hide the page (T-1103).
 * A Jira admin (global ADMINISTER) counts too: Jira can answer ADMINISTER_PROJECTS false for a
 * site admin who is not in the project's admin role. Uses the existing read:jira-work scope.
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';

export interface ProjectPermissionsPort {
  /** True when the caller may administer `projectKey`. Throws if Jira cannot answer. */
  canAdministerProject(projectKey: string): Promise<boolean>;
  /**
   * True when the caller may edit this issue or administer its project ("Not relevant here",
   * T-0603). Throws if Jira cannot answer.
   */
  canEditIssueOrAdminister(issueId: string): Promise<boolean>;
}

interface RawMyPermissions {
  permissions?: Record<string, { havePermission?: boolean } | undefined>;
}

/** Raw mypermissions response → can administer. Exported for tests. */
export const hasProjectAdmin = (raw: RawMyPermissions): boolean =>
  raw.permissions?.ADMINISTER_PROJECTS?.havePermission === true ||
  raw.permissions?.ADMINISTER?.havePermission === true;

/** Raw mypermissions response → may edit the issue or administer the project. Exported for tests. */
export const hasEditOrAdmin = (raw: RawMyPermissions): boolean =>
  raw.permissions?.EDIT_ISSUES?.havePermission === true || hasProjectAdmin(raw);

export function createProjectPermissions(jira: JiraRequester): ProjectPermissionsPort {
  return {
    async canAdministerProject(projectKey) {
      return hasProjectAdmin(
        await jira.json<RawMyPermissions>(
          route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=ADMINISTER_PROJECTS,ADMINISTER`,
        ),
      );
    },
    async canEditIssueOrAdminister(issueId) {
      return hasEditOrAdmin(
        await jira.json<RawMyPermissions>(
          route`/rest/api/3/mypermissions?issueId=${issueId}&permissions=EDIT_ISSUES,ADMINISTER_PROJECTS,ADMINISTER`,
        ),
      );
    },
  };
}

/** In-memory port for tests: only `adminOf` projects are administrable. */
export class FakeProjectPermissions implements ProjectPermissionsPort {
  calls = 0;
  constructor(
    private readonly adminOf: ReadonlySet<string> = new Set(),
    /** Issue ids the caller may edit. */
    private readonly editable: ReadonlySet<string> = new Set(),
  ) {}

  async canAdministerProject(projectKey: string): Promise<boolean> {
    this.calls++;
    return this.adminOf.has(projectKey);
  }

  async canEditIssueOrAdminister(issueId: string): Promise<boolean> {
    this.calls++;
    return this.editable.has(issueId);
  }
}
