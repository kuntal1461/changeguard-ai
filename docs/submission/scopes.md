# Scopes and egress: minimal-scope review (T-1701 prep)

Checked against `manifest.yml` on Dec 18, 2026 (app 4.x, development environment). Use this page for the Marketplace security questions, the Devpost technology section and the T-1701 "minimal scopes" check. Re-check it after any manifest change.

## Scopes

The manifest asks for fifteen scopes: three for Jira and storage, two Confluence read scopes (design docs and echo search), six read-only Teamwork Graph scopes used as the viewing user only, and four for the Teamwork Graph connector that publishes findings (T-1502, added Dec 18 on a branch; not yet deployed). An org admin grants the Teamwork Graph ones and must connect the connector; without that those features hide themselves or publish nothing. Nothing else.

| Scope | Why ChangeGuard needs it | Calls that use it | Could it be smaller? |
| --- | --- | --- | --- |
| `read:jira-work` | Read the story text and its history, so the app knows what changed and when. Read links, statuses, fix versions and permissions, so it knows the tests, the release and what the viewer may see. JQL for the project page, the Rovo actions and echo search. | `GET /rest/api/3/issue/{key}`, `/issue/{key}/changelog`, `/field`, `/status/{id}`, `/project/{key}`, `/project/{key}/versions`, `/issueLinkType`, `/mypermissions`, `/filter/my`; `POST /rest/api/3/search/jql`, `POST /rest/api/3/issue/bulkfetch` (drops linked issues the viewer cannot open) | No. Every read surface (panel, glance, project page, validator, Rovo, MCP, triggers) needs issue data. There is no narrower classic Jira read scope that covers changelogs and JQL. |
| `write:jira-work` | Write the `changeguard` issue property (JQL search and board filters). After a person confirms: comments asking approvers to re-approve, retest tasks and their links, saved filters, remote links for confirmed link suggestions, and the demo issues from "Use demo data". | `PUT /issue/{key}/properties/changeguard`, `POST /issue`, `PUT /issue/{key}`, `POST /issue/{key}/comment`, `POST /issueLink`, `POST /issue/{key}/remotelink`, `POST /filter` | No. The issue property alone needs it. User-initiated writes require confirmation. An admin may also opt in to the automatic High/Critical risk comment, which is off by default. Comments and tasks track completed writes by story version and code state. |
| `storage:app` | Forge key-value storage: one capped record per issue, project settings, code connection health, link suggestion decisions, the code-area map, demo progress (`demo:{projectKey}`). | `@forge/kvs` | No. This is the app's only database. |
| `read:page:confluence` | Read the title and version number of Confluence pages linked to an issue as design docs, so a page edit after sign-off is noticed. | `GET /wiki/api/v2/pages/{id}` | No. The version number is the only way to see that a linked page changed. |
| `search:confluence` | CQL search: Confluence pages that still mention a value the story removed (echo search), and design doc suggestions for an issue. | `GET /wiki/rest/api/search` | No. CQL search needs this scope. |
| `read:graph:issue:jira` | Teamwork Graph: start a query from the Jira issue (read-only, as the viewing user). | Teamwork Graph curated queries | No: every work-item query starts here. |
| `read:graph:commit:external` | Find commits linked to the issue that a webhook missed (cross-check). | Teamwork Graph | Could drop it; the cross-check would then hide itself. |
| `read:graph:pull-request:external` | Read pull requests linked to the issue. | Teamwork Graph | Could drop it; only pull request status would go. |
| `read:graph:deployment:external` | Deployments after a sign-off, for rule R17 (deployed code differs from what was approved). | Teamwork Graph | Could drop it; R17 would hide itself. |
| `read:graph:project:jira` | Teams linked to the issue's projects ("notify the Checkout team"). | Teamwork Graph | Could drop it with the next scope; the team line would hide. |
| `read:graph:team:atlassian` | Team names for that line. | Teamwork Graph | As above. |
| `write:object:jira` | Teamwork Graph connector (T-1502): write one small finding per issue with an out-of-date sign-off (roles, risk band, kind of change, link to the issue). | `@forge/teamwork-graph` `setObjects`, as the app, background paths only | No: required by the `graph:connector` module. Drop all four (and the module) to stop publishing. |
| `read:object:jira` | Required by the `graph:connector` module alongside the write scope. | Teamwork Graph connector | No, while the connector exists. |
| `delete:object:jira` | Withdraw a finding once the sign-offs are current again, the issue is gone or its readers cannot be confirmed. | `@forge/teamwork-graph` `deleteObjectsByExternalId` | No: the connector mirrors deletions. |
| `read:jira-user` | Each published finding is readable only by the accounts that can browse its issue; Jira tells the app who they are. Account ids go into the graph object's access list; they are not stored in Forge storage. | `GET /rest/api/3/user/viewissue/search?issueKey=` (as the app) | Only by not publishing. Without it every finding would have to be workspace-wide, which ChangeGuard never does. |

**Not requested, on purpose:**

- No Confluence write scopes, and no `read:confluence-content.summary`: the two read scopes above cover page versions, titles and search excerpts.
- The Teamwork Graph read scopes are read-only. Publishing goes only through the `graph:connector` module and its three `*:object:jira` scopes; findings are never workspace-wide.
- No `manage:jira-configuration`. The release gate is a `jira:workflowValidator` module; a Jira admin adds it to a transition by hand.
- No `report:personal-data`. The app stores account ids only, never display names or emails from Jira. `read:jira-user` (T-1502) is used only to list the account ids that can browse an issue, for the graph access list. *(TODO(user): confirm in the partner portal whether a personal-data reporting declaration is still asked for apps that store account ids. If it is, add the personal data reporting API and update data-security.md.)*

## Who the app acts as

`asUser()` in every resolver (panel, glance, project page, settings), every Rovo action and MCP tool, the Demo tab and link-suggestion confirmations. `asApp()` only in the issue trigger, the code web trigger, the echo worker, the release gate validator and the Teamwork Graph connector (its `onConnectionChange` function and the hourly `graph-publish-sweep`), where no user is present. Details: data-security.md, "Who the app acts as".

## Egress

| Address | Declared in | Why | What is sent | What comes back |
| --- | --- | --- | --- | --- |
| `api.bitbucket.org` | `permissions.external.fetch.backend` | Bitbucket push webhooks carry no file lists. Without them every commit counts as material, tests-only commits cannot stay quiet and high-risk paths never fire. | `GET /2.0/repositories/{workspace}/{repo}/diffstat/{sha}` with a read-only repository access token (`BITBUCKET_TOKEN`, encrypted Forge variable) in the `Authorization` header. Only the workspace, repository name and commit id. No Jira data. | File paths and change counts. At most 20 commits per delivery, 3 pages, 100 files per commit. |

No other outbound host. GitHub webhooks include file lists, so no GitHub API call is made.

**Consequence: not "Runs on Atlassian".** Any declared egress makes the app ineligible for the badge. This was a deliberate choice on Dec 17 (ADR-0002 amendment 2). Do not claim the badge in the listing, the Devpost text or the video.

**Without the token:** if `BITBUCKET_TOKEN` is not set, no call is made and Bitbucket commits count as material (the PRD's fallback). The app still works; it is just less precise for Bitbucket.

## Inbound

The repository web trigger (`code-webhook`) uses static responses (202, 401, 500). Bitbucket deliveries need the URL token (`WEBHOOK_URL_TOKEN`); GitHub deliveries need a valid HMAC-SHA256 signature (`WEBHOOK_SECRET`). "Simulate a push" on the Demo tab calls the same operation inside the app. The optional `merge-qa-check` trigger returns a limited QA verdict per requested issue key when a separately encrypted `MERGE_CHECK_TOKEN` and `MERGE_CHECK_PROJECTS` allowlist are configured. The independent companion app uses Bitbucket repository/PR read scopes and Forge web-trigger host egress. See [companion setup](../../companion/bitbucket/README.md).

## Modules (for reference)

`jira:issuePanel`, `jira:issueContext`, `jira:projectPage`, `jira:projectSettingsPage`, `jira:workflowValidator`, `jira:entityProperty`, `trigger` (issue created and updated, `ignoreSelf`), `webtrigger`, `consumer` (echo queue), `rovo:agent`, `action` (8), `rovo:mcp` (off per site until an admin enables it), `graph:connector` (T-1502, publishes nothing until an org admin connects it) and `scheduledTrigger` (hourly graph sweep).

**Deploying the T-1502 change:** new scopes make a major version. `forge lint` reports `MAJOR_VERSION_RULE` as an approval, so run `forge deploy` interactively (or `forge deploy --approve MAJOR_VERSION_RULE`), then `forge install --upgrade` on the site (user approval; an org admin, because of the Teamwork Graph scopes), then connect it in Atlassian Administration → Apps → Connected apps → ChangeGuard → Connections.

## What remains for T-1701

All of these change live sites or create public links, so each needs the user's go-ahead. Claude does not run them unasked.

- [ ] **Final manifest review.** Re-read this page, data-security.md and privacy-policy.md against the final `manifest.yml`. Verify any optional companion app separately.
- [ ] **`app.rovo` block.** The metadata is documented but commented in `manifest.yml`: the installed Forge CLI 16.2.0 manifest validator rejects the field. Recheck a compatible release before Jan 5, 2027 and enable the block. The remaining main manifest passes full local schema validation; authenticated `forge lint` still needs Forge login.
- [ ] **`forge lint`** clean on the final manifest using the updated CLI.
- [ ] **Production variables (user).** `forge variables set --encrypt -e production` for `WEBHOOK_SECRET`, `WEBHOOK_URL_TOKEN` and `BITBUCKET_TOKEN`. Use fresh values, not the development ones.
- [ ] **Production deploy (user).** `forge deploy -e production`.
- [ ] **Distribution link (user).** Developer console → the app → Distribution → share, which gives the install link for Devpost. TODO(user): paste it into devpost.md and listing.md.
- [ ] **Second-site test (user).** Install from the link on a second, clean Jira Cloud site with no setup. Pass: the panel shows on an issue; project page → ChangeGuard → Demo → "Use demo data" finishes; the limit story shows a stale QA sign-off; "Simulate a push" makes the rounding story stale; Rovo answers if Rovo is on that site (T-1604: first tracked change in under 2 minutes).
- [ ] **Keep it running** through judging (Jan 5 to Feb 3, 2027): no production deploy that changes scopes after submission, since that asks every site to re-consent.
