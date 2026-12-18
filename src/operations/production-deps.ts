/** Real dependencies for Forge functions. `app` only in triggers, webhooks and the validator. */
import { randomUUID } from 'node:crypto';
import { createConfluenceSearch, disabledConfluenceSearch } from '../adapters/confluence/cql';
import { jiraAs, type Who } from '../adapters/jira/client';
import { createConfluencePages } from '../adapters/confluence/pages';
import { createJiraComments } from '../adapters/jira/comments';
import { createJiraFilters } from '../adapters/jira/filters';
import { createJiraDemo } from '../adapters/jira/demo-issues';
import { createJiraIssues } from '../adapters/jira/issues';
import { createJiraTasks } from '../adapters/jira/tasks';
import { createJiraTextSearch } from '../adapters/jira/text-search';
import { createEchoQueue } from '../adapters/queue/echo-queue';
import { createEchoScanLog } from '../adapters/storage/echo-scans';
import { createProjectPermissions } from '../adapters/jira/permissions';
import { createJiraSearch } from '../adapters/jira/search';
import { createStatusNames } from '../adapters/jira/statuses';
import { createIssueVisibility } from '../adapters/jira/visibility';
import { codeWebhookUrl } from '../adapters/code-hosts/webhook-url';
import { createDesignLinks, createJiraRemoteLinks } from '../adapters/jira/remote-links';
import { createCodeConnectionStore } from '../adapters/storage/code-connection';
import { createGraphCheckStore } from '../adapters/storage/graph-checks';
import { createJiraProjects } from '../adapters/jira/projects';
import { createTeamworkGraph } from '../adapters/teamwork-graph/client';
import { createConfigStore } from '../adapters/storage/config';
import { createDeliveryLog } from '../adapters/storage/deliveries';
import { createDemoStateStore } from '../adapters/storage/demo-state';
import { createDesignStore } from '../adapters/storage/design-docs';
import { createGateOverrideStore } from '../adapters/storage/gate-overrides';
import { forgeKeyLister, forgeKvs } from '../adapters/storage/kv';
import { createNotificationLog } from '../adapters/storage/notifications';
import { createPanelPrefsStore } from '../adapters/storage/panel-prefs';
import { createRecordStore } from '../adapters/storage/records';
import { createRemediationLog } from '../adapters/storage/remediations';
import { createRuleFeedbackLog } from '../adapters/storage/rule-feedback';
import type { RemediationDeps } from './create-remediation-tasks';
import type { TrackingDeps } from './deps';
import type { ChangeImpactDeps } from './get-change-impact';
import type { StaleListDeps } from './list-stale-approvals';
import type { SettingsDeps } from './update-project-settings';
import type { NotifyDeps } from './notify-approvers';
import type { PrefsDeps } from './panel-preferences';
import type { ReleaseGateDeps } from './check-release-gate';
import type { ReadinessDeps } from './get-release-readiness';
import type { VersionExportDeps } from './get-version-export';
import type { OverrideDeps } from './override-release-gate';
import type { RuleFeedbackDeps } from './rule-feedback';
import type { FilterDeps } from './saved-filters';
import type { EchoScanDeps } from './scan-echoes';
import { ECHO_SEARCH_CONFLUENCE, GRAPH_PUBLISH, TEAMWORK_GRAPH } from '../shared/config/defaults';
import { createIssueAudience } from '../adapters/jira/audience';
import { createGraphPublishStore } from '../adapters/storage/graph-publish';
import { createGraphConnector } from '../adapters/teamwork-graph/connector';
import type { PublishDeps } from './publish-finding';
import type { CodeConnectionDeps } from './get-code-connection';
import type { LinkDecisionDeps } from './decide-link';
import type { DemoDeps } from './use-demo-data';
import type { DemoGuardDeps } from './demo-guard';
import type { DesignLinkDeps } from './suggest-design-docs';

/**
 * As the app (triggers, webhook), the severity policy may add one High/Critical comment
 * (T-0903, when the project switched it on); as the user it never comments on its own.
 */
export function productionDeps(who: Who): TrackingDeps {
  return {
    jira: createJiraIssues(jiraAs(who)),
    records: createRecordStore(forgeKvs),
    config: createConfigStore(forgeKvs),
    now: () => new Date().toISOString(),
    newId: () => randomUUID(),
    log: (message) => console.log(message),
    codeConnection: createCodeConnectionStore(forgeKvs),
    graphChecks: createGraphCheckStore(forgeKvs),
    // Linked design pages (T-1201): remote links and page versions, read as the same caller.
    design: {
      store: createDesignStore(forgeKvs),
      links: createDesignLinks(jiraAs(who)),
      pages: createConfluencePages(who),
    },
    ...(who === 'app'
      ? {
          autoNotify: {
            comments: createJiraComments(jiraAs('app')),
            notifications: createNotificationLog(forgeKvs),
          },
          echoes: { queue: createEchoQueue(), scans: createEchoScanLog(forgeKvs) },
          hierarchy: { search: createJiraSearch(jiraAs('app')) },
          ...(GRAPH_PUBLISH ? { publish: graphPublishParts() } : {}),
        }
      : {}),
  };
}

/** Teamwork Graph publishing (T-1502): connector, Jira readers and state, all as the app. */
function graphPublishParts(): Omit<PublishDeps, 'now' | 'log'> {
  return {
    connector: createGraphConnector(),
    audience: createIssueAudience(jiraAs('app')),
    store: createGraphPublishStore(forgeKvs, forgeKeyLister),
  };
}

/** Hourly sweep and connection changes (T-1502): as the app, stored records only. */
export function graphPublishDeps(): PublishDeps & {
  records: ReturnType<typeof createRecordStore>;
} {
  return {
    ...graphPublishParts(),
    records: createRecordStore(forgeKvs),
    now: () => new Date().toISOString(),
    log: (message) => console.log(message),
  };
}

/** Echo worker (T-0703): searches Jira and Confluence as the app (`ECHO_SEARCH_CONFLUENCE`). */
export function echoScanDeps(): EchoScanDeps {
  return {
    ...productionDeps('app'),
    textSearch: createJiraTextSearch(jiraAs('app')),
    confluence: ECHO_SEARCH_CONFLUENCE ? createConfluenceSearch('app') : disabledConfluenceSearch,
    scans: createEchoScanLog(forgeKvs),
  };
}

/**
 * Panel reads: everything as the viewing user, including what they may see. With the site's
 * cloud id (from the resolver or action context) they also read Teamwork Graph as the user
 * (T-0408, T-1206, T-1501); without it, those features stay hidden.
 */
export function panelDeps(cloudId?: string): ChangeImpactDeps {
  return {
    ...productionDeps('user'),
    visibility: createIssueVisibility(jiraAs('user')),
    ...(TEAMWORK_GRAPH && cloudId
      ? {
          graph: { port: createTeamworkGraph(), cloudId },
          projects: createJiraProjects(jiraAs('user')),
        }
      : {}),
  };
}

/** Settings page: the admin check and the field list run as the viewing user. */
export function settingsDeps(): SettingsDeps {
  const jira = jiraAs('user');
  return {
    config: createConfigStore(forgeKvs),
    permissions: createProjectPermissions(jira),
    jira: createJiraIssues(jira),
    statuses: createStatusNames(jira),
    log: (message) => console.log(message),
  };
}

/** Panel "Notify QA": the comment is written as the viewing user. */
export function notifyDeps(): NotifyDeps {
  return {
    ...productionDeps('user'),
    comments: createJiraComments(jiraAs('user')),
    notifications: createNotificationLog(forgeKvs),
  };
}

/** Project page: search, admin check and issue reads as the viewing user; records from storage. */
export function projectPageDeps(): ReadinessDeps & VersionExportDeps & OverrideDeps {
  const jira = jiraAs('user');
  return {
    search: createJiraSearch(jira),
    jira: createJiraIssues(jira),
    permissions: createProjectPermissions(jira),
    records: createRecordStore(forgeKvs),
    config: createConfigStore(forgeKvs),
    overrides: createGateOverrideStore(forgeKvs),
    now: () => new Date().toISOString(),
    log: (message) => console.log(message),
  };
}

/** Rovo actions and MCP tools: every Jira call as the user who asked (asUser). */
export function agentDeps(cloudId?: string): ChangeImpactDeps {
  return panelDeps(cloudId);
}

/** "Which approvals are stale in PAY?": the JQL search runs as the user. */
export function staleListDeps(): StaleListDeps {
  return {
    search: createJiraSearch(jiraAs('user')),
    records: createRecordStore(forgeKvs),
    log: (message) => console.log(message),
  };
}

/**
 * Panel and Rovo "Create retest tasks": tasks, links and the optional re-approval comment are
 * written as the user.
 */
export function remediationDeps(): RemediationDeps {
  return {
    ...notifyDeps(),
    visibility: createIssueVisibility(jiraAs('user')),
    tasks: createJiraTasks(jiraAs('user')),
    remediations: createRemediationLog(forgeKvs),
  };
}

/** Panel "Not relevant here": the edit/admin check runs as the viewing user. */
export function ruleFeedbackDeps(): RuleFeedbackDeps {
  return {
    ...productionDeps('user'),
    permissions: createProjectPermissions(jiraAs('user')),
    feedback: createRuleFeedbackLog(forgeKvs),
  };
}

/** Panel "Save as filter": the filter is created as, and owned by, the viewing user. */
export function filterDeps(): FilterDeps {
  const jira = jiraAs('user');
  return {
    jira: createJiraIssues(jira),
    filters: createJiraFilters(jira),
    log: (message) => console.log(message),
  };
}

/** Release gate validator: stored state, plus the target status name read as the app. */
export function releaseGateDeps(): ReleaseGateDeps {
  return {
    records: createRecordStore(forgeKvs),
    config: createConfigStore(forgeKvs),
    overrides: createGateOverrideStore(forgeKvs),
    statuses: createStatusNames(jiraAs('app')),
    log: (message) => console.log(message),
  };
}

/** Panel design docs: reads, CQL suggestions and the confirmed link, all as the viewing user. */
export function designLinkDeps(): DesignLinkDeps {
  const deps = productionDeps('user');
  return {
    ...deps,
    design: {
      store: createDesignStore(forgeKvs),
      links: createDesignLinks(jiraAs('user')),
      pages: createConfluencePages('user'),
    },
  };
}

/** Read-only: the viewer's rule feedback list for the panel's undo buttons. */
export const ruleFeedbackLog = () => createRuleFeedbackLog(forgeKvs);

/** The viewer's own panel preferences (view picked, tour done), keyed by their account id. */
export function prefsDeps(): PrefsDeps {
  return { prefs: createPanelPrefsStore(forgeKvs), now: () => new Date().toISOString() };
}

/** Project page "Code connection": health, suggestions and the admin check as the viewing user. */
export function codeConnectionDeps(): CodeConnectionDeps {
  const jira = jiraAs('user');
  return {
    search: createJiraSearch(jira),
    records: createRecordStore(forgeKvs),
    codeConnection: createCodeConnectionStore(forgeKvs),
    permissions: createProjectPermissions(jira),
    webhookUrl: codeWebhookUrl,
    now: () => new Date().toISOString(),
    log: (message) => console.log(message),
  };
}

/** Project page "Confirm link" / "Not this issue": the remote link and permission check as the user. */
export function linkDecisionDeps(): LinkDecisionDeps {
  const jira = jiraAs('user');
  return {
    ...productionDeps('user'),
    codeConnection: createCodeConnectionStore(forgeKvs),
    remoteLinks: createJiraRemoteLinks(jira),
    permissions: createProjectPermissions(jira),
  };
}

/**
 * Project page "Use demo data" and "Simulate a push" (T-1602): every Jira call as the viewing
 * user (an admin). Echo search is queued like on the background paths, so the demo's removed
 * limit is looked for in other issues; the echo worker itself runs as the app.
 */
/** Issue trigger's demo check: storage, and labels read as the app only when needed. */
export function demoGuardDeps(): DemoGuardDeps {
  return {
    jira: createJiraIssues(jiraAs('app')),
    demoState: createDemoStateStore(forgeKvs),
    now: () => new Date().toISOString(),
  };
}

export function demoDeps(): DemoDeps {
  const jira = jiraAs('user');
  return {
    ...productionDeps('user'),
    echoes: { queue: createEchoQueue(), scans: createEchoScanLog(forgeKvs) },
    demo: createJiraDemo(jira),
    permissions: createProjectPermissions(jira),
    demoState: createDemoStateStore(forgeKvs),
    deliveries: createDeliveryLog(forgeKvs),
    clockMs: () => Date.now(),
  };
}

/**
 * The site address as the viewing user (Jira serverInfo), for Rovo answers whose context gives
 * no issue or page URL: links then point at this site, never at a made-up one. Undefined on error.
 */
export async function siteUrlAsUser(): Promise<string | undefined> {
  try {
    return await createIssueAudience(jiraAs('user')).siteUrl();
  } catch {
    return undefined;
  }
}
