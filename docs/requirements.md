# ChangeGuard AI — Hackathon and build requirements

Everything you need *outside* the code: the Codegeist rules, accounts, hosting, APIs, scopes, demo data and the platform questions to answer in M0.

## 1. Codegeist 2026 rules and how we meet them

**Deadline:** Tue Dec 22, 2026, 12:00 pm PT / 3:00 pm EST = **Wed Dec 23, 1:30 am IST**. Submit on Devpost.

| Rule | What it means for us | Where it is covered |
| --- | --- | --- |
| Build on Forge | The whole app is one Forge app with no external servers | [implementation.md](implementation.md#1-where-it-runs-hosting) |
| Integrate at least one Atlassian product | Jira (core), plus Confluence, Bitbucket, Rovo, Teamwork Graph | [architecture.md](architecture.md) |
| Category | **Apps for Software Teams** (the regulated-industry angle is pitch colour only; enter one category) | PRD summary |
| Access: installation link plus instructions | Forge distribution link from the production environment, plus judge instructions | T-1701, T-1705 |
| Demo video under 5 minutes, public on YouTube | Follow the script in section 8 | T-1704 |
| Name the category and bonus prizes, with materials | See the bonus table below | T-1705 |
| Explanation of how it meets the technology requirement | A short text: Forge modules used, products integrated | T-1705 |
| Forge LLM is optional | Not used: Rovo does the language work, so there is no usage cost | PRD security section |

**Bonus prizes ($1,500 each, 6 winners per bonus)**

> ✅ **Verified from the official rules (pasted Dec 16, 2026):** *"The same Submission can win up to one Grand Prize and one Bonus Prize."* Building for all four bonuses buys **at most one**. **Decided Dec 16: primary bonus = Best Agents (Rovo agent)**; MCP, Teamwork Graph and the Marketplace listing are still built (full scope).

**Official rules: key facts**

| Topic | Rule |
| --- | --- |
| Submission deadline | Tue **Dec 22, 2026, 12:00 pm Pacific** (3:00 pm EST, **Wed Dec 23, 1:30 am IST**) |
| Judging period | Jan 5, 2027 – Feb 3, 2027 (the app must keep working on judges' sites the whole time) |
| Winners announced | Around Feb 15, 2027 |
| Grand prizes (per category) | 1st $15,000 + 2 tickets to Team 2027 (AMER); 2nd $8,000; 3rd $5,000 |
| Bonus prizes | $1,500 × 6 each: Best Agents, Best MCP, Best Teamwork Graph, Best Marketplace |
| Prize limit | **One Grand Prize + one Bonus Prize** per submission |
| Judging | Stage 1: pass/fail on fit with the theme and use of the required APIs. Stage 2: five equally weighted criteria. **Ties are broken by the first criterion: Technological Implementation.** |
| Best Agents | `rovo:agent`, `rovo:agentConnector`, or reusable `rovo:skill` + `rovo:action` that other agents can invoke |
| Best MCP | Tools exposed via the Atlassian MCP server with `rovo:mcp`; **can be combined with open-source skill.md files** for third-party agents |
| Functionality | Must install in a judge's test environment via an installation link and **work as shown in the video** |
| Judge instructions | **Detailed instructions for every configuration step and integration** are required → simulated pushes and "Use demo data" matter |
| Video | Under 5 minutes, public on YouTube, shows the app working, no third-party trademarks or copyrighted music without permission |
| Existing work | New, or rebuilt on Forge after Oct 27, 2026 |
| Multiple submissions | Allowed if substantially different |
| Participation prize | Swag for the first 300 eligible submissions (max 4 per submission) |

| Bonus | Requirement | Our entry | Evidence to submit |
| --- | --- | --- | --- |
| Best Agents | `rovo:agent`, `rovo:agentConnector`, or reusable `rovo:skill` / `action` modules | `rovo:agent` "ChangeGuard" + 8 `action` modules other agents can call | Manifest excerpt, video segment |
| Best app with Atlassian MCP | A Forge app that exposes an MCP server | `rovo:mcp` module exposing the 8 actions as tools | Tool list screenshot, MCP client recording |
| Best Teamwork Graph integration | Writes data into the graph and/or reads from the TWG API | Read owners and teams; write findings if allowed | Query and result |
| Best Marketplace published app | Listed, or submitted for listing | Free listing | Listing URL or review ticket link |

**Judging (20% each):** technological implementation, design, potential impact, innovation, presentation. See section 8 for how each maps to the app.

## 2. Accounts and environments

| Need | Where | Cost | Record here |
| --- | --- | --- | --- |
| Atlassian account + API token (for `forge login`) | id.atlassian.com → Security → API tokens | Free | — (never commit the token) |
| Developer site with Jira + Confluence | developer.atlassian.com → "Create a developer site" | Free | Site URL: **`kuntal1461.atlassian.net`** ✅ |
| Rovo enabled on that site | Admin → AI and Rovo | Included | Enabled: ✅ (Dec 16) |
| Second clean site for the judge-install test | Same as above | Free | Site URL: `__________` |
| Bitbucket Cloud workspace + repo `payment-service` | bitbucket.org | Free | Workspace: **`changeguard-demo`**, repo https://bitbucket.org/changeguard-demo/payment-service (private) ✅ |
| GitHub repo (optional, for the dev-info path) | github.com + "GitHub for Jira" app on the site | Free | — |
| Marketplace vendor account | marketplace.atlassian.com → "Become a partner" | Free | Partner name: **ChangeGuard** ✅ |
| Devpost account, registered for Codegeist 2026 | devpost.com | Free | Registered ✅ (project entry created) |
| YouTube channel for the video | youtube.com | Free | — |
| Privacy policy and support pages | A public page (for example a GitHub Pages site or a Confluence public page) | Free | URLs: `__________` |

**PAY workflow (Dec 16):** To Do, In Progress, In QA, QA Approved, PO Approved, UAT Passed, Done; the four added statuses allow transitions from any status.

Hosting: **none needed.** Forge runs the code, stores the data and serves the UI inside Atlassian Cloud. The only public pages you need are the privacy policy and the support contact for the Marketplace.

## 3. Tools on your machine

| Tool | Version | Why |
| --- | --- | --- |
| Node.js | 22 LTS or newer (24.x is installed) | Forge CLI and the runtime |
| Forge CLI (`@forge/cli`) | latest | Create, deploy, install, tunnel, logs |
| Git | any | Version control |
| VS Code + Claude Code | — | Development with the `.claude/` workflow |
| An MCP client (Claude Code or MCP Inspector) | — | Testing and recording the MCP bonus |
| Screen recorder | — | Demo video |

## 4. APIs we call

All calls go through `@forge/api` (`requestJira`, `requestConfluence`, `requestBitbucket`, with `asUser()` or `asApp()`).

**Jira Cloud REST v3**

| Purpose | Endpoint | Used by |
| --- | --- | --- |
| Read issue fields, links, sub-tasks, changelog | `GET /rest/api/3/issue/{key}?expand=changelog` | Trigger, panel |
| Find the acceptance criteria field by name | `GET /rest/api/3/field` | First-run (T-1601) |
| Statuses for evidence mapping | `GET /rest/api/3/project/{key}/statuses` | First-run |
| Remote links (Confluence pages, PRs) | `GET/POST /rest/api/3/issue/{key}/remotelink` | Impact, link inference |
| JQL search (echoes, children, stale lists) | `POST /rest/api/3/search/jql` | Echoes, project page |
| Create retest tasks | `POST /rest/api/3/issue` | Remediation |
| Link issues | `POST /rest/api/3/issueLink` | Remediation |
| Comment with mentions | `POST /rest/api/3/issue/{key}/comment` | Notifications, re-approval |
| Issue property for JQL | `PUT /rest/api/3/issue/{key}/properties/changeguard` | After every assessment |
| Fix versions | `GET /rest/api/3/project/{key}/versions` | Readiness, export |
| Saved filters | `POST /rest/api/3/filter` | FR-49 |
| Development and deployment information | ⚑ to confirm in T-0106 (dev-status or GraphQL DevOps API) | Code sync, deployment drift |

**Confluence Cloud REST**

| Purpose | Endpoint |
| --- | --- |
| CQL search for echoes and design suggestions | `GET /wiki/rest/api/search?cql=…` |
| Page and version info for design drift | `GET /wiki/api/v2/pages/{id}` and `/versions` |
| Create the release evidence pack page | `POST /wiki/api/v2/pages` |

**Bitbucket Cloud REST 2.0**

| Purpose | Endpoint |
| --- | --- |
| PR details and state | `GET /2.0/repositories/{ws}/{repo}/pullrequests/{id}` |
| PR files | `GET /2.0/repositories/{ws}/{repo}/pullrequests/{id}/diffstat` |
| Commit files | `GET /2.0/repositories/{ws}/{repo}/diffstat/{sha}` |
| Commits on a branch | `GET /2.0/repositories/{ws}/{repo}/commits/{branch}` |

**Forge platform APIs**

| Package | Use |
| --- | --- |
| `@forge/api` | Product REST calls, `asUser` / `asApp` |
| `@forge/kvs` | Forge storage (issue records, config) |
| `@forge/events` | Async queue for echo search and other long work |
| `@forge/resolver` | Backend for the UI |
| `@forge/react` | UI Kit components |
| `@forge/bridge` | `invoke`, `router`, `view`, opening Rovo chat (confirm) |
| Rovo `action` / `rovo:agent` / `rovo:mcp` | Agent and MCP surfaces |
| Teamwork Graph API | `asUser().requestTeamworkGraph(query, variables, operationName)` from `@forge/api` 8.6 (as the user only); curated queries (Dec 17, T-0408) |

## 5. Scopes

Start with these, then let `forge lint` add what is missing. Keep the list short, because the Marketplace security review reads it.

`read:jira-work`, `write:jira-work`, `read:jira-user`, `storage:app`, the Confluence read/search scope (current granular name), the Confluence page write scope (for the evidence pack), Bitbucket repository and pull request read scopes, and the Rovo, MCP, Teamwork Graph and workflow validator scopes that those modules require.

**Teamwork Graph scopes (added Dec 17 on branch `feat/teamwork-graph`, held for approval):** `read:graph:issue:jira` (every work-item query starts there), `read:graph:commit:external` and `read:graph:pull-request:external` (cross-check, T-0408), `read:graph:deployment:external` (R17, T-1206), `read:graph:project:jira` and `read:graph:team:atlassian` (owning teams, T-1501). All read-only. **Needs:** an org admin to grant them at install (Connected apps → ChangeGuard → Permissions), and `forge install --upgrade` after the deploy, because a scope change makes a major version (`forge lint` reports it as an approval). Without a scope the graph returns no rows, so the features hide; `main` keeps working without them.

## 6. Demo data

The seed script (T-1603) and the "Use demo data" button (T-1602) build exactly this. Every test and the video use it.

**Jira project `PAY` (Scrum, company-managed)**

- Workflow statuses: To Do → In Progress → In QA → QA Approved → PO Approved → UAT Passed → Ready for Release → Done
- Custom field: "Acceptance Criteria" (paragraph)
- Issue types: Epic, Story, Sub-task, Test, Task
- Link type: "Tests" (*tests* / *is tested by*)
- Fix version: **2.4** (unreleased)

| Key | Type | Content | Role in the demo |
| --- | --- | --- | --- |
| PAY-100 | Epic | Payment limits | Hierarchy propagation |
| PAY-102 | Story | "Implement payment transaction limit". v2 AC: "Maximum transaction amount is ₹1,00,000." | Worked example A (requirement drift, 94 Critical) |
| PAY-103 | Sub-task of 102 | Backend validation | Impact: review |
| PAY-104 | Story, *blocks* 102 | Checkout UI limit message | Impact: check |
| PAY-110, 111, 112 | Test, *tests* 102 | Each names AC-1 or AC-2 | Retest plan |
| PAY-118 | Story | "Round limit checks to two decimals" | Worked example B (code drift, 76 High) |
| PAY-119, 120 | Test, *tests* 118 | — | Retest plan |
| PAY-130 | Story | Still says "1,00,000" | Echo |
| PAY-140 | Story | Typo-fix only | Contrast: stays green |

**Confluence space `PAY`**: page "Payment limits spec" (contains "1,00,000"; linked to PAY-102) and page "Limit service design" (with a diagram macro; linked as the design doc).

**Bitbucket repo `payment-service`**

| Branch / PR | Commits | Files |
| --- | --- | --- |
| `PAY-102-transaction-limit`, PR #41 (open), head `a1b2c3` | 2 | `src/payment/LimitValidator.java`, `web/checkout/limit.ts` |
| `PAY-118-rounding`, PR #57, head `d4e5f6` at QA time; later `7a8b9c` "Refactor limit rounding", merged | 3 | `src/payment/Rounding.java`, `src/payment/LimitValidator.java` |
| `PAY-140-typo` | 1 test-only commit | `test/payment/LimitValidatorTest.java` |

Real SHAs differ from the PRD's; the seed script records them, and the video uses the real ones.

**Project config:** high-risk path `src/payment/**`; default minor paths.

## 7. Platform check results (filled in by M0)

Status key: **Docs** = answered from documentation, not yet tested on our site. **Live** = tested on the dev site. Researched Dec 16, 2026.

| # | Question | Answer | Source / doc link | Effect if "no" |
| --- | --- | --- | --- | --- |
| P1 | One Forge app gets Jira and Bitbucket events? Event names? | **Docs: very likely NO.** Forge multi-product apps cover Jira + Confluence on one site; Bitbucket is installed per *workspace*. A known issue says deploying a manifest that mixes site scopes and Bitbucket workspace scopes fails: "Workspace scopes can not be used with site scopes". Calling Jira from a Bitbucket app is also reported as not allowed. Event names exist: `avi:bitbucket:push:repository` (scope `read:repository:bitbucket`), `avi:bitbucket:created:pullrequest`, `avi:bitbucket:updated:pullrequest` (scope `read:pullrequest:bitbucket`). | [Bitbucket events](https://developer.atlassian.com/platform/forge/events-reference/bitbucket), [app compatibility](https://developer.atlassian.com/platform/forge/app-compatibility/), [ECO-329](https://jira.atlassian.com/browse/ECO-329), [requestJira from Bitbucket](https://community.developer.atlassian.com/t/error-when-calling-requestjira-from-bitbucket-app/78832) | **Decided: webhooks → web trigger ([ADR-0002](adr/0002-code-changes-via-webhooks.md))** |
| P2 | Dev information (commits, PRs, files) readable from Forge? Which API/scope? | **Partly (corrected by the external review, Dec 16).** The dev-panel endpoint `/rest/dev-status/` is private (401), and the devinfo REST API is provider-only. **But** the Teamwork Graph curated query `jiraWorkItemDevelopmentArtifacts` returns an issue's linked PRs, commits, branches, builds and deployments, **as the user only**. It cannot replace webhooks (web triggers have no user), but it can cross-check missed events when the panel opens. Whether our GitHub/Bitbucket data, freshness and commit timestamps come through is **unverified** → P12. | [Dev info REST](https://developer.atlassian.com/cloud/jira/software/rest/api-group-development-information/), [TWG curated queries](https://developer.atlassian.com/platform/teamwork-graph/curated-queries/), [community: dev panel from Forge](https://community.developer.atlassian.com/t/how-to-access-linked-repositories-shown-in-developer-panel-via-forge-app/93296) | Webhooks remain primary (ADR-0002); TWG is a cross-check (T-0408) |
| P3 | Deployment information readable? | **Possibly yes (corrected by the external review, Dec 16):** TWG `jiraWorkItemLinkedExternalDeployments` / development artifacts include deployments, as the user. Verify with P12. | [TWG curated queries](https://developer.atlassian.com/platform/teamwork-graph/curated-queries/) | FR-41 depends on P12; hide the feature if unavailable |
| P4 | `rovo:mcp` module available and enabled for the install? | **YES (Preview), confirmed by the external review, Dec 16.** Tools at `https://mcp.atlassian.com/forge/<appId>`; off by default per install (admin enables it). **Add `app.rovo` to the manifest:** `rovo:mcp` apps without it cannot deploy from Jan 5, 2027. One community report of a "not allowed to expose its tools" error. | [rovo:mcp](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/), [RFC-134](https://community.developer.atlassian.com/t/rfc-134-forge-rovo-tools-and-mcp/100683) | FR-31 dropped |
| P5 | Teamwork Graph API callable from the app on the site? Read / write? | **READ yes (Preview/EAP), as the user only; confirmed by the external review, Dec 16.** The API is read-only; **writing needs a separate `graph:connector` module**. An **org admin must install** an app with TWG scopes. Raw Cypher is closed to new apps → use curated queries. | [Call the TWG API](https://developer.atlassian.com/platform/forge/call-the-teamwork-graph-api/), [bridge requestTeamworkGraph](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/requestTeamworkGraph/), [limitations](https://developer.atlassian.com/platform/teamwork-graph/limitations-and-considerations/) | T-1501 OK in the panel; T-1502 via `graph:connector` **(built Dec 18, live check pending: connector writes as the app with per-object `USER` access lists, docs [connector module](https://developer.atlassian.com/platform/forge/manifest-reference/modules/teamwork-graph-connector/), [permissions](https://developer.atlassian.com/platform/teamwork-graph/permissions/); needs an org admin to connect it)** |
| P6 | `jira:workflowValidator` can call a Forge function and read storage in time? | **YES (Preview), confirmed.** Function or Jira expression. **Use a function reading KVS:** an expression reading the issue property is simpler, but users who can edit the issue may overwrite the property through REST. No UI Kit config screen. Test in a company-managed project. | [jira:workflowValidator](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-workflow-validator/) | — |
| P7 | Bitbucket merge check module; can it warn without blocking? | **Docs: YES, but in a Bitbucket app.** `bitbucket:mergeCheck` with triggers such as `on-merge` and `on-code-pushed`; a check set to "Not required" is informational only (a warning). Because of P1 it must live in a separate Bitbucket app. | [bitbucket:mergeCheck](https://developer.atlassian.com/platform/forge/manifest-reference/modules/bitbucket-merge-check), [custom merge checks](https://support.atlassian.com/bitbucket-cloud/docs/set-up-and-use-custom-merge-checks/) | FR-45 needs a companion Bitbucket app, or is dropped |
| P8 | Rovo enabled on the dev site and on the judges' sites? | **Live (Dec 16): YES on our site.** admin.atlassian.com → AI and Rovo: Rovo access allowed for all apps, beta AI/Rovo features on. Judges' sites: unknown. **Caution:** `rovo.isEnabled()` has been [reported](https://community.developer.atlassian.com/t/rovo-isenabled-returns-true-even-when-rovo-is-not-activated-on-the-tenant/99270) to return true without Rovo → also handle a failed `rovo.open` gracefully. | [bridge rovo API](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/rovo/) | Rovo bonus at risk; ask on the Codegeist forum |
| P9 | Panel can open Rovo chat with the agent and a prompt? | **Docs: YES.** `rovo.open({ type: 'forge', agentKey, agentName, prompt })` from `@forge/bridge` (UI only). | [bridge rovo API](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/rovo/) | — |
| P10 | Does JQL `text ~` match "1,00,000"? | **Docs (Dec 17, T-0704): not reliably; search every form.** Atlassian documents that special characters, listed as `+ . , ; ? \| * / % ^ $ # @ [ ]`, are not supported in text search and are ignored inside an exact-phrase search; that the index keeps only words and numbers; and that stemming and stop words apply. How a grouped number is split into tokens is not documented, so "1,00,000" (Indian grouping), "100,000" and "100000" cannot be assumed to match each other. **Queries follow this:** each removed number is searched as an exact phrase in every form, ORed (`text ~ "\"1,00,000\"" OR text ~ "\"100000\"" OR text ~ "\"100,000\""`), and every hit is re-checked in code by numeric value on whole numbers (`core/impact/echo-values.ts` `matchedLine`), which also drops loose matches such as "1,00,0000". **Live answer (Dec 18, demo site one-atlas-o8r4w):** `text ~ "\"1,00,000\""` and `text ~ "\"₹1,00,000\""` both return the issue whose text says "₹1,00,000"; `text ~ "100000"` returns nothing. So the phrase in its written form matches, and the ungrouped form does not match a grouped number. The queries already search every written form as a phrase. | [Search for work items using the text field](https://support.atlassian.com/jira-software-cloud/docs/search-for-work-items-using-the-text-field/), [Search syntax for text fields](https://support.atlassian.com/jira-software-cloud/docs/search-syntax-for-text-fields/), [special characters in phrase search](https://confluence.atlassian.com/jiracore/search-syntax-for-text-fields-1528201846.html) | Already handled: all forms are searched |
| P11 | Action names: `action` vs `rovo:action`; is `rovo:skill` needed? | **Docs: YES.** The reference lists `action`, `rovo:agent`, `rovo:skill`, `rovo:mcp`. `rovo:skill` is optional. | [action](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/), [rovo:skill](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-skill/) | — |
| P12 | Does the TWG curated query `jiraWorkItemDevelopmentArtifacts` return our repo's commits/PRs (with timestamps) and deployments for a PAY issue? | **Pending: live check** once a repo is connected to Jira (M2/M3). **Docs (Dec 17):** the query exists (args `id: ID!` work item ARI, `first` ≤ 25, `after`); `ExternalCommit` has `hash`, `message`, `createdAt`; `ExternalPullRequest` has `pullRequestId`, `title`, `status` but no head commit; deployments come from `jiraWorkItemLinkedExternalDeployments` (`state`, `lastUpdatedAt`, `environment`) and carry **no commit list** (only through a persisted Cypher query, which needs a browser login to register), so R17 infers "deployed" by time. Errors arrive inside HTTP 200; missing scopes give empty results, not errors. Unconfirmed live: the ARI format `ari:cloud:jira:{cloudId}:issue/{id}`, `cloudId` in the Rovo action payload, the `SUCCESSFUL` state value and the `environment { displayName }` selection. Built behind fallbacks on `feat/teamwork-graph`. | [TWG curated queries](https://developer.atlassian.com/platform/teamwork-graph/curated-queries/) | T-0408 `[-]`; FR-41 hidden |

### Code-drift fallback (P1 + P2) — **decided: option A, see [ADR-0002](adr/0002-code-changes-via-webhooks.md)**

Code drift (FR-9, FR-12, FR-33) is half of the core story, and neither planned path (Bitbucket events in the Jira app, or reading Jira dev info) looks possible. Options, best first:

| Option | How | Pros | Cons |
| --- | --- | --- | --- |
| **A. Webhooks → Forge web trigger (recommended to try first)** | The Jira app exposes a `webtrigger` URL. The team adds it as a repository webhook in Bitbucket (push, PR events) and/or GitHub. The app checks a shared secret, links the commit to an issue by key, and records the code event. | Works for Bitbucket **and** GitHub; near real time; one app; **no outbound calls** (inbound only, so it stays "Runs on Atlassian" friendly); GitHub push payloads include changed file lists | One manual setup step per repo (shown in the connection health card, FR-42); Bitbucket push payloads have no file lists → those events count as material (the PRD fallback) unless option C adds them |
| B. Companion Bitbucket Forge app | A second small Forge app in the Bitbucket workspace receives events (and runs the merge check, FR-45) and forwards them to the Jira app's web trigger | Native Bitbucket events and file lists; enables FR-45 | Two apps to build, deploy, install and list; more demo setup for judges |
| C. Jira app polls the Bitbucket/GitHub REST API | Scheduled trigger with an admin-provided access token | File lists for Bitbucket | Outbound egress (affects "Runs on Atlassian"); token handling; not real time |

**Suggested:** A for the core (and the demo), plus B only if time allows for the merge check. Record the decision in the milestone log and, if accepted, as ADR-0002.

## 8. Submission pack (from the PRD)


Each of the five judging criteria (20% each) maps to something a judge can see in the installed app or the video.

| Criterion | What the judges are told to look for | What ChangeGuard shows |
| --- | --- | --- |
| Technological implementation | Real, non-trivial, not one hardcoded path | Issue and code triggers, coalescing, AC-item diffing, requirement and code classifiers, echo search and a rules engine with unit tests; works on any issue the judge edits, with no setup |
| Design | A complete product, not a proof of concept | Two-lane timeline, nudges, panel tabs, release readiness, release gate, agent and remediation built with Atlassian components, plus a closed loop from change to re-approval |
| Potential impact | A specific problem for a real audience | Requirement and code changes that slip past sign-off, shown with the payments examples; audit export for regulated teams |
| Innovation | Novel and different from existing tools | Sign-offs bound to requirement and code, echo detection, and per-criterion and per-path classification, rather than generic link flags |
| Presentation | Clear end-to-end video and pitch | The 5-minute script below |

**Demo video script (under 5 minutes)**

1. 0:00–0:25 — The problem: QA approved on Friday. On Monday the limit changed in the story and a "small refactor" landed in the code. Jira still says approved.
2. 0:25–0:45 — Install on a clean site with no setup. PAY-102's two-lane timeline shows Dev on v1 and QA on v2 at PR #41, all green.
3. 0:45–1:25 — Requirement drift: the product owner changes the limit and adds the premium exemption. The nudge appears, they record "Compliance asked for a lower cap" and notify QA.
4. 1:25–2:15 — QA's view: the red requirement lane, the diff with the number called out, impact including the two code files, two echoes, and a score of 94 with each rule.
5. 2:15–2:50 — Implementation drift: on PAY-118 a developer pushes "Refactor limit rounding" to payment code. Within a minute the code lane turns red, the panel names the commit, and the score is 76.
6. 2:50–3:05 — Contrast: a typo fix and a test-only commit; both stay green.
7. 3:05–3:45 — Remediation: Rovo drafts the premium-customer test, retest tasks are created, QA re-approves, and the timeline turns green with the reason in the history.
8. 3:45–4:25 — Release manager: release 2.4 readiness by drift type; the release gate blocks a stale story; Rovo answers "Is release 2.4 ready?"; an MCP client asks the same question; Teamwork Graph names the owning team.
9. 4:25–4:50 — Audit export and the Marketplace listing.
10. 4:50–5:00 — Close: "Never let an outdated approval become a production defect."

**Submission checklist**

- [ ] Installation link (Forge distribution) tested on a second, clean site, with no setup needed
- [ ] Judge instructions: install, click "Use demo data" or run the seed script, which issue to edit and which branch to push to
- [ ] Demo video uploaded to YouTube, public, under 5 minutes
- [ ] Category: Apps for Software Teams
- [ ] Bonus entries with evidence: Rovo agent (manifest excerpt), MCP (tool list and client demo), Teamwork Graph (query and result), Marketplace (listing or review ticket link)
- [ ] Explanation of how the app uses Forge, Jira, Confluence, Bitbucket or Jira development information, Rovo, MCP and Teamwork Graph
- [ ] Devpost form complete before Dec 22, 2026, 3:00pm EST
