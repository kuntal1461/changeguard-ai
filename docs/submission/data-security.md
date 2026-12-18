# Data security answers (Marketplace "Privacy and security" tab)

Draft answers for the partner portal questionnaire. The portal's exact questions change; map each answer to the closest question. Facts match `manifest.yml`, `docs/architecture.md` and ADR-0002 on Dec 18, 2026. Scope and egress reasons in detail: [scopes.md](scopes.md). **Re-check after the final manifest**, including the optional companion app if distributed.

## Hosting and egress

| Question | Answer |
| --- | --- |
| Where does the app run? | On Atlassian Forge (Node.js 22 runtime). No servers of our own. |
| Does the app store data outside Atlassian? | No. All app data is in Forge storage (key-value store) for the customer's site, plus one Jira issue property (`changeguard`). |
| Does the app send data outside Atlassian? | **Yes, to one host:** `api.bitbucket.org`, declared in the manifest under `permissions.external.fetch.backend`. Read-only `GET /2.0/repositories/{workspace}/{repo}/diffstat/{sha}` to get the files a commit changed. Sends the workspace, repository name and commit id, with a read-only repository access token in the `Authorization` header; receives file paths and change counts. No Jira data is sent. If no token is set, no call is made. |
| Inbound traffic | The repository web trigger receives Bitbucket Cloud and GitHub webhooks (push and pull request events). Accepted only with a valid HMAC-SHA256 signature (GitHub) or a secret URL token compared in constant time (Bitbucket). Response is static (202, 401 or 500), so the endpoint returns no data. The Demo tab's "Simulate a push" does not use the web trigger. An optional second Forge web trigger provides a minimal read-only QA verdict for the independent Bitbucket merge-check app, authenticated by a separate encrypted header token and a project allowlist. Disabled until configured. Requests contain issue keys, head commit SHA and file paths; responses contain only verdicts (`retest`, `no-retest`, `unknown`) for the requested keys. The companion requires Bitbucket read scopes and Forge web-trigger host egress. See [companion setup](../../companion/bitbucket/README.md). |
| "Runs on Atlassian" eligible? | **No.** The Bitbucket egress above makes the app ineligible. This was a deliberate trade-off (ADR-0002 amendment 2): without file lists, every Bitbucket commit would count as a material change. |
| Uses third-party AI / LLM? | No. Forge LLM is not used. The Rovo agent runs in Atlassian's Rovo; the app gives it data through Forge actions. |
| Analytics or tracking? | None. |

## Data types

| Type | Stored? | Detail |
| --- | --- | --- |
| End-user content (issue text) | Yes | Requirement fields of tracked issues: summary, description, acceptance criteria, components, fix versions, priority, labels. Full text only for the latest version and signed-off versions; up to 20 versions. Echoes: up to 10 Jira issue or Confluence page matches per story, with a bounded matching excerpt that still holds a removed value. |
| Code metadata | Yes | Commit ids, first lines of commit messages, branches, pull request numbers, titles and descriptions (≤ 1,000 characters for commits without an issue key), file paths, times, repository names. Per install: repository delivery counts and the last 50 commits without an issue key (for link suggestions); a component-to-folder map learned from linked commits. |
| Personal data | Yes, limited | Atlassian account ids (who edited, signed off, dismissed, overrode, confirmed a link, ran the demo); reasons people type; commit authors as the code host sends them (Bitbucket account id, or the raw author string, which can contain a name and email; GitHub username). |
| Design documents | Yes, metadata | Linked Confluence page ids, titles, version numbers and repository design file metadata. Up to 10 docs × 20 versions per tracked issue. |
| Teamwork Graph | Yes, metadata | Commit, pull request and deployment metadata used for the graph cross-check, subject to granted access. |
| Teamwork Graph (written) | Yes, when an org admin connects the connector | One finding per issue with an out-of-date sign-off: issue key and id, roles, "stale" or "may be out of date", kind of change, risk score and band, issue link. Readable only by the account ids Jira lists as able to browse that issue (sent as the object's access list, not stored by the app). Withdrawn when resolved; all of it is deleted by Atlassian when the admin disconnects the connector (T-1502). |
| Source code | No | Metadata only (see above). File contents are never fetched. |
| Credentials | Yes, as encrypted Forge variables set by the app's administrators | `WEBHOOK_SECRET` (signature secret), `WEBHOOK_URL_TOKEN` (URL token for Bitbucket), `BITBUCKET_TOKEN` (repository access token, Repositories: Read only). Optional merge check: `MERGE_CHECK_TOKEN` (separate encrypted token), project allowlist in `MERGE_CHECK_PROJECTS`, and encrypted companion `MERGE_CHECK_URL`. Never stored in app storage, never shown in the UI (the Code connection tab shows the webhook address with a `<URL token>` placeholder), never logged. |
| Payment or financial data | No | (The demo data mentions payment limits; that is issue text.) |
| Logs | Forge logs | Issue keys and ids, project keys, error messages. Not designed to hold issue text or secrets. The webhook logs only whether a rejected call carried a token and its length, never the value. |

## Retention

| Data | Cap |
| --- | --- |
| Story versions per issue | 20 (signed-off versions kept beyond that while needed) |
| Code events per issue | 50 |
| History entries per issue | 50 |
| Echoes per issue | 10 |
| Files per pull request or commit | 100 |
| Bookkeeping (comments and retest tasks already created) | 20 per issue |
| Rule feedback per project | 50 |
| Repositories in code connection health | 20, each with its last 50 commits |
| Commits without an issue key | Last 50 per install |
| Link suggestion decisions | Last 200 confirmed and 200 rejected per project |
| Component-to-code map | 30 components × 20 folders per project |
| Demo progress (`demo:{projectKey}`) | One small record per project that used the demo |

A record that is still over Forge's per-value size limit after capping is refused with an error, not silently cut.

**Uninstall.** Atlassian deletes the app's Forge storage under its Forge retention policy. TODO(user): confirm the current period in the Forge storage docs. Comments, tasks, links, remote links, saved filters, demo issues and the `changeguard` issue property stay in Jira as site data.

## Encryption

- At rest and in transit: provided by Forge (Atlassian-managed storage and HTTPS). The app adds no storage of its own.
- Secrets: Forge encrypted variables (`forge variables set --encrypt`).
- Outbound call to Bitbucket: HTTPS, bearer token in a header, never in the URL. Repository and commit id are validated before they are put in the URL; pagination `next` links are followed only on the same host; at most 3 pages.

## Who the app acts as (authorization)

| Surface | Acts as | Notes |
| --- | --- | --- |
| Issue panel, sidebar status, project page | The signed-in user (`asUser`) | Linked issues and echoes the user cannot see are removed from what they are shown (one bulk check). Link suggestions are shown only for issues the viewer can open. |
| Demo tab ("Use demo data", "Simulate a push") | The signed-in user | Project admins only, checked on the server. "Use demo data" writes only after the user confirms; every issue it creates carries the label `changeguard-demo`. |
| Code connection: confirm a link | The signed-in user | Needs edit-issue or project-admin permission, checked as the user. Adds a remote link as the user after a confirmation. The webhook address is shown to project admins only. |
| Rovo actions and MCP tools | The signed-in user | The one write action (create retest tasks) returns a preview first and writes only after the user confirms. |
| Project settings | The signed-in user | Server checks `ADMINISTER_PROJECTS` on every read and save; project taken from the Forge context, never from the request. |
| Issue trigger, code webhook, echo worker | The app (`asApp`) | No user is present. They store versions, code events and echoes and update the issue property. Jira echo search stays inside the issue’s own project. Confluence echoes use CQL search. What they store is shown through the user-filtered surfaces above. The opt-in High/Critical comment (off by default) is written as the app. |
| Release gate validator | The app | Reads stored state; one status-name lookup. Fails open (allows and logs) if storage or Jira cannot answer. |

Recorded actions (sign-off, reasons, dismissals, overrides, link decisions, demo runs) take the account id from the Forge context, never from the request body, so they cannot be faked through the UI.

## Scopes (from `manifest.yml`, Dec 18)

| Scope | Why |
| --- | --- |
| `read:jira-work` | Read issues, changelogs, links, statuses, versions, permissions; JQL search (project page, Rovo actions, echo search) |
| `write:jira-work` | Issue property; after the user confirms: comments, retest tasks, issue links, remote links, saved filters, demo issues |
| `storage:app` | Forge storage |

The manifest also includes `read:page:confluence`, `search:confluence`, the six read-only Teamwork Graph scopes and the four Teamwork Graph connector scopes (`write:object:jira`, `read:object:jira`, `delete:object:jira`, `read:jira-user`) listed in [scopes.md](scopes.md). Modules: `jira:issuePanel`, `jira:issueContext`, `jira:projectPage`, `jira:projectSettingsPage`, `jira:workflowValidator`, `jira:entityProperty`, `trigger`, `webtrigger`, `consumer`, `rovo:agent`, `action` (8), `rovo:mcp`, `graph:connector`, `scheduledTrigger`. `rovo:mcp` is off per site until an admin enables it.

## Security practices

- Pure rule engine with unit tests (no network, no clock inside the engine); TODO(user): test count *(771 on Dec 17)* automated tests run in CI on every change.
- JQL inputs are validated (project keys match `^[A-Z][A-Z0-9_]*$`) and quoted.
- CSV exports prefix cells starting with `= + - @` to block formula injection.
- Writes to Jira are idempotent per story version and code state, so retries do not duplicate comments or tasks. The demo is idempotent per step.
- Triggers ignore the app's own events, so the app cannot loop on its own writes.
- Vulnerability reports: TODO(user): support email (team address).
