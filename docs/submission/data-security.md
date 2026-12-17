# Data security answers (Marketplace "Privacy and security" tab)

Draft answers for the partner portal questionnaire. The portal's exact questions change; map each answer to the closest question. Facts match `manifest.yml`, `docs/architecture.md` and ADR-0002 on Dec 17, 2026. **Re-check after the final manifest** (Rovo, MCP and any Confluence scope may add scopes).

## Hosting and egress

| Question | Answer |
| --- | --- |
| Where does the app run? | Entirely on Atlassian Forge (Node.js 22 runtime). No servers of our own. |
| Does the app store data outside Atlassian? | No. All app data is in Forge storage (key-value store) for the customer's site, plus one Jira issue property (`changeguard`). |
| Does the app send data outside Atlassian? | One host: `api.bitbucket.org`, declared in the manifest under `permissions.external.fetch.backend`. Read-only `GET /2.0/repositories/{workspace}/{repo}/diffstat/{sha}` to get the files a commit changed. Sends workspace, repository name and commit id; receives file paths. No Jira data is sent. |
| Inbound traffic | One Forge web trigger receives Bitbucket Cloud and GitHub webhooks (push and pull request events). Accepted only with a valid HMAC-SHA256 signature or a secret URL token (compared in constant time). Response is static (202, 401 or 500), so the endpoint returns no data. |
| "Runs on Atlassian" eligible? | **No**, because of the Bitbucket egress above. |
| Uses third-party AI / LLM? | No. Forge LLM is not used. The Rovo agent runs in Atlassian's Rovo; the app gives it data through Forge actions. |
| Analytics or tracking? | None. |

## Data types

| Type | Stored? | Detail |
| --- | --- | --- |
| End-user content (issue text) | Yes | Requirement fields of tracked issues: summary, description, acceptance criteria, components, fix versions, priority, labels. Full text only for the latest version and signed-off versions; up to 20 versions. |
| Personal data | Yes, limited | Atlassian account ids (who edited, signed off, dismissed, overrode); reasons people type; commit authors as the code host sends them (Bitbucket account id, or the raw author string, which can contain a name and email; GitHub username). |
| Source code | No | Metadata only: commit ids, messages, branches, PR numbers and titles, file paths, times. |
| Credentials | Yes, as encrypted Forge variables set by the admin | `WEBHOOK_SECRET` (signature secret), `WEBHOOK_URL_TOKEN` (URL token for Bitbucket), `BITBUCKET_TOKEN` (repository access token, Repositories: Read only). Never stored in app storage, never shown in the UI, never logged. |
| Payment or financial data | No | (The demo data mentions payment limits; that is issue text.) |
| Logs | Forge logs | Issue keys and ids, project keys, error messages. Not designed to hold issue text or secrets. The webhook logs only whether a rejected call carried a token and its length, never the value. |

## Retention

| Data | Cap |
| --- | --- |
| Story versions per issue | 20 (signed-off versions kept beyond that while needed) |
| Code events per issue | 50 |
| History entries per issue | 50 |
| Files per pull request or commit | 100 |
| Bookkeeping (comments and retest tasks already created) | 20 per issue |
| Rule feedback per project | 50 |
| Echoes per issue *(feature planned)* | 10 |

A record that is still over Forge's per-value size limit after capping is refused with an error, not silently cut.

**Uninstall.** Atlassian deletes the app's Forge storage under its Forge retention policy `<confirm period in Forge docs>`. Comments, tasks, links, saved filters and the `changeguard` issue property stay in Jira as site data.

## Encryption

- At rest and in transit: provided by Forge (Atlassian-managed storage and HTTPS). The app adds no storage of its own.
- Secrets: Forge encrypted variables (`forge variables set --encrypt`).
- Outbound call to Bitbucket: HTTPS, bearer token in a header, never in the URL. Repository and commit id are validated before they are put in the URL; pagination `next` links are followed only on the same host; at most 3 pages.

## Who the app acts as (authorization)

| Surface | Acts as | Notes |
| --- | --- | --- |
| Issue panel, sidebar status, project page | The signed-in user (`asUser`) | Linked issues the user cannot see are removed from what they are shown (one bulk check). Confluence pages are not filtered yet; the app has no Confluence scope today, so it does not read them. |
| Rovo actions and MCP tools | The signed-in user | The one write action (create retest tasks) returns a preview first and writes only after the user confirms. |
| Project settings | The signed-in user | Server checks `ADMINISTER_PROJECTS` on every read and save; project taken from the Forge context, never from the request. |
| Issue trigger, code webhook | The app (`asApp`) | No user is present. They store versions and code events and update the issue property. They do not show data to anyone. The opt-in High/Critical comment (off by default) is written as the app. |
| Release gate validator | The app | Reads stored state; one status-name lookup. Fails open (allows and logs) if storage or Jira cannot answer. |

Recorded actions (sign-off, reasons, dismissals, overrides) take the account id from the Forge context, never from the request body, so they cannot be faked through the UI.

## Scopes (from `manifest.yml`, Dec 17)

| Scope | Why |
| --- | --- |
| `read:jira-work` | Read issues, changelogs, links, statuses, versions, permissions; JQL search |
| `write:jira-work` | Issue property, comments, retest tasks, issue links, saved filters |
| `storage:app` | Forge storage |

Modules: `jira:issuePanel`, `jira:issueContext`, `jira:projectPage`, `jira:projectSettingsPage`, `jira:workflowValidator`, `jira:entityProperty`, `trigger`, `webtrigger`, `rovo:agent`, `action` (8), `rovo:mcp`. `rovo:mcp` is off per site until an admin enables it.

## Security practices

- Pure rule engine with unit tests (no network, no clock inside the engine); `<N>` automated tests run in CI on every change.
- JQL inputs are validated (project keys match `^[A-Z][A-Z0-9_]*$`).
- CSV export prefixes cells starting with `= + - @` to block formula injection.
- Writes to Jira are idempotent per story version and code state, so retries do not duplicate comments or tasks.
- Triggers ignore the app's own events, so the app cannot loop on its own writes.
- Vulnerability reports: `<support email>`.
