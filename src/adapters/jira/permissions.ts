/**
 * Is the caller a project admin? One Jira call (`mypermissions`) made as the viewing user, so
 * the settings resolver can refuse non-admins on the server, not only hide the page (T-1103).
 * Jira admins also have ADMINISTER_PROJECTS. Uses the existing read:jira-work scope.
 */
import { route } from '@forge/api';
import type { JiraRequester } from './client';

export interface ProjectPermissionsPort {
  /** True when the caller may administer `projectKey`. Throws if Jira cannot answer. */
  canAdministerProject(projectKey: string): Promise<boolean>;
}

interface RawMyPermissions {
  permissions?: Record<string, { havePermission?: boolean } | undefined>;
}

/** Raw mypermissions response → can administer. Exported for tests. */
export const hasProjectAdmin = (raw: RawMyPermissions): boolean =>
  raw.permissions?.ADMINISTER_PROJECTS?.havePermission === true;

export function createProjectPermissions(jira: JiraRequester): ProjectPermissionsPort {
  return {
    async canAdministerProject(projectKey) {
      return hasProjectAdmin(
        await jira.json<RawMyPermissions>(
          route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=ADMINISTER_PROJECTS`,
        ),
      );
    },
  };
}

/** In-memory port for tests: only `adminOf` projects are administrable. */
export class FakeProjectPermissions implements ProjectPermissionsPort {
  calls = 0;
  constructor(private readonly adminOf: ReadonlySet<string> = new Set()) {}

  async canAdministerProject(projectKey: string): Promise<boolean> {
    this.calls++;
    return this.adminOf.has(projectKey);
  }
}
