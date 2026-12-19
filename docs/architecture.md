# ChangeGuard AI — Architecture

> Split from [the v3 master document](source/ChangeGuard-AI-PRD-and-architecture-v3.md). **Deliberate differences** (plus small clarifications such as the storage-cap detail under "Limits"): (1) "Code layout" below replaces the master's layout with the lightweight architecture chosen in [ADR-0001](adr/0001-lightweight-feature-core-architecture.md); (2) code activity arrives through repository **webhooks to a Forge web trigger**, not Bitbucket Forge events or a scheduled dev-info sync ([ADR-0002](adr/0002-code-changes-via-webhooks.md)), because the platform does not allow those (requirements.md §7). Where the diagram and tables below say "Bitbucket events" or "Scheduled code sync", read "code webhook". Everything else is unchanged. See also: [PRD](prd.md), [folder structure](folder-structure.md), [implementation](implementation.md).

## System architecture

ChangeGuard is a single Forge app with no external servers of its own (its only outbound call is to the Bitbucket API for commit file lists). Every entry point calls one shared change engine, so the triggers, the panel, the project page, the release gate, Rovo and MCP always give the same answer.

```mermaid
flowchart TB
  subgraph S[Where people work]
    P[Jira issue panel]
    PP[Jira project page]
    W[Jira workflow transition]
    R[Rovo chat]
    M[MCP clients]
  end
  subgraph A[ChangeGuard Forge app]
    UI[UI resolvers]
    V[Release gate validator]
    RA[Rovo actions]
    MT[MCP tools]
    T[Issue trigger: created, updated]
    CT[Code trigger: Bitbucket push and PR events]
    SC[Scheduled code sync: Jira development information]
    subgraph E[Change engine: deterministic rules, no LLM]
      direction LR
      E1[Coalesce edits] --> E2[Normalise, split AC items] --> E3[Diff and classify requirement and code] --> E4[Bind evidence and baselines] --> E5[Impact set and echoes] --> E6[Score risk rules]
    end
    REM[Remediation: tasks, comments]
    ST[(Forge storage + JQL issue property)]
  end
  subgraph PL[Atlassian platform and code hosts]
    JE[Jira events]
    JR[Jira REST + JQL search]
    DI[Jira development and deployment information]
    BB[Bitbucket Cloud events and API]
    CF[Confluence pages + CQL search]
    TWG[Teamwork Graph]
  end
  P --> UI
  PP --> UI
  W --> V
  R --> RA
  M --> MT
  UI --> E
  RA --> E
  MT --> E
  V -->|reads stored state| ST
  JE --> T --> E
  BB --> CT --> E
  DI --> SC --> E
  JR -->|issues, links, echoes| E
  CF -->|pages, echoes| E
  TWG -->|owners, teams| E
  E --> ST
  E --> REM
  REM -->|writes after user confirms| JR
  T -->|findings via graph:connector, as the app| TWG
```

There are three ways in for changes: the issue trigger for requirement edits, Bitbucket events for code on Bitbucket Cloud, and a scheduled sync of Jira's development information for GitHub and GitLab. The engine reads Jira, Confluence and Teamwork Graph and keeps its results in Forge storage. It changes Jira only through remediation actions a user has confirmed. The release gate reads stored state only, so it stays fast inside a transition.

**Forge modules**

| Module | Purpose |
| --- | --- |
| `trigger` on `avi:jira:created:issue` and `avi:jira:updated:issue` | Capture requirement versions and status-based evidence |
| `trigger` on Bitbucket push and pull request events | Capture code activity for issues whose key appears in the branch, commit or PR (confirm event names, and whether one app can serve Jira and Bitbucket) |
| `scheduledTrigger` | Sync code activity from Jira development information for GitHub and GitLab, and refresh panels when needed (confirm API access from Forge) |
| `jira:issuePanel` (UI Kit) | The ChangeGuard panel, timeline and nudges in each issue |
| `jira:issueContext` (UI Kit) | Status at a glance in the issue sidebar (FR-46). Reads the stored record only, as the user (`operations/get-stored-record.ts`); it never records or re-assesses, so it cannot race the panel's catch-up |
| `jira:projectSettingsPage` (UI Kit) | Per-project settings (FR-28), project admins only (T-1103) |
| `webtrigger` `merge-qa-check` (dynamic) → `mergeQaWebhook` | Read-only QA verdicts for the optional companion Bitbucket app (FR-45, T-1304). The merge checks themselves (`bitbucket:mergeCheck` × 2) live in the separate Forge app in `companion/bitbucket/`; see "Merge check (FR-45)" under Integrations |
| `jira:projectPage` (UI Kit) | Three tabs. Releases: readiness, the stale table, per-issue history and gate overrides (T-1101, T-1102, T-1104, T-1105). Code connection: repository health, setup steps and link suggestions (T-1301, T-1302). Exports: CSV audit export, release sign-off pack and release notes draft (T-1106, T-1204, T-1205) |
| `jira:workflowValidator` (Preview) | Opt-in release gate, backed by the `releaseGate` function (T-1104); no configuration screen (UI Kit is not supported there), the settings page holds the on/off switch and status |
| `rovo:agent` | The ChangeGuard agent and its prompt |
| Rovo `action` × 8 | The shared operations, callable by this agent and others |
| MCP server module (name to confirm) | The same operations as MCP tools |
| `jira:entityProperty` | Indexes the `changeguard` issue property for JQL |
| `function` | Resolver, trigger, code sync, validator and action handlers |

**Code architecture: lightweight, feature folders on top of a pure core**

The "change engine" in the diagram above is `src/core/`. Everything else is arranged around it so that every entry point gives the same answer and two people can work in parallel. The full tree, the dependency rule and "where does my code go" are in [folder-structure.md](folder-structure.md); the reasoning and trade-offs are in [ADR-0001](adr/0001-lightweight-feature-core-architecture.md).

```mermaid
flowchart LR
  subgraph EP[Entry points — src/features/]
    T[tracking: issue + code triggers, code sync]
    UI[issue-panel · glance · project-page]
    V[release-gate validator]
    RV[agents: Rovo actions = MCP tools]
  end
  OPS[src/operations/<br/>8 shared operations + record-* use cases]
  CORE[src/core/<br/>pure change engine]
  AD[src/adapters/<br/>Jira · Confluence · Bitbucket · TWG · storage]
  T --> OPS
  UI --> OPS
  RV --> OPS
  V -->|reads stored state only| AD
  OPS --> CORE
  OPS --> AD
```

| Diagram box above | Lives in |
| --- | --- |
| Change engine (coalesce → normalise → diff/classify → bind → impact → score) | `src/core/` (`requirement/`, `code/`, `evidence/`, `impact/`, `risk/`, `assess.ts`) |
| UI resolvers, panel, sidebar, project page | `src/features/issue-panel/`, `glance/`, `project-page/` |
| Issue trigger, code trigger, scheduled code sync | `src/features/tracking/` |
| Release gate validator | `src/features/release-gate/` |
| Rovo actions and MCP tools | `src/features/agents/` → `src/operations/` |
| Remediation (tasks, comments) | `src/features/remediation/` → `src/operations/create-remediation-tasks.ts` |
| Forge storage, JQL issue property, Jira/Confluence/Bitbucket/TWG calls | `src/adapters/` |

```text
src/
  index.ts        handler exports named in manifest.yml
  core/           pure: types.ts, requirement/, code/, evidence/, risk/rules/, impact/, assess.ts
  operations/     use cases shared by every surface
  adapters/       jira/, confluence/, bitbucket/, teamwork-graph/, storage/
  features/       tracking/, issue-panel/, glance/, project-page/, remediation/, release-gate/, agents/, …
  shared/         ui/, copy.ts, config/
test/             fixtures/, golden/, fakes/   (unit tests sit next to their files)
scripts/          seed-demo.ts
```

**Stack:** TypeScript on the Forge Node.js runtime, UI Kit (`@forge/react`) with Atlassian design components, Forge storage, and Vitest for the engine. No Spring Boot, database or external AI key.

---

## Data model and storage

All state lives in Forge storage (key-value store) inside the customer's site, with one record per tracked issue. A small summary is copied to a Jira issue property for search.

**Keys**

| Key pattern | Holds | Written by |
| --- | --- | --- |
| `issue:{projectKey}:{issueId}` | The issue's ChangeGuard record (below) | Triggers, code sync, panel actions, agent actions |
| `config:{projectKey}` | Status-to-evidence mapping, acceptance criteria field id, rule weights and feedback, minor and high-risk path patterns, release gate settings (`ProjectConfig`; read merged over `DEFAULT_PROJECT_CONFIG`) | First-run detection, settings page (`operations/update-project-settings.ts`, validated: status names ≤ 100 chars and one role each, AC field `customfield_N` or automatic, known rule ids with weights 0–2, ≤ 50 path patterns of ≤ 200 chars without spaces, non-empty gate status, `autoCommentHighRisk` true/false), rule feedback (`operations/rule-feedback.ts`, through the same validation). Optional `autoCommentHighRisk` (severity policy comment, default off; kept outside `core/types.ts` as `SeverityPolicySettings` in `operations/severity-policy.ts` until the contract is updated) |
| `config:global` | Site-wide first-run state (`GlobalConfig`): the acceptance criteria field found by name (`acFieldId`; an exact name such as "Acceptance criteria" first, else a field whose name contains "acceptance criteri"; re-checked at most daily while none is found), tracked project keys (`projectKeys`, used to link code), `detectedAt` | First-run detection (`operations/setup.ts`). A failed field lookup never blocks tracking: it is logged and tried again on the next event. Every issue read goes through `readTrackedIssue`, so a project's own AC field (settings) wins over the one found on the site (T-1604). Choosing a different AC field makes the next change of that issue a new version |
| `codesync:cursor` | Last sync time per project for development information | Scheduled code sync |
| `gateoverride:{projectKey}:{issueId}` | Release gate override: `{ by, at, reason, version, signOffIds, materialShas? }`. Covers the story version, stale sign-offs and retained material commit identities | Project page, project admins only (`operations/override-release-gate.ts`) |
| `notified:{issueId}` | Last 20 "Notify QA" keys (requirement version plus code state), so one comment is written per requirement version + code state | Panel "Notify" / "Request re-approval" action, severity policy comment (shared, so the same drift never gets two comments) |
| `remediation:{issueId}` | Last 20 requirement version + code states, each with test key → retest task key created for it | Panel "Create retest tasks" and the Rovo `create-remediation-tasks` action (`operations/create-remediation-tasks.ts`) |
| `echoscan:{issueId}` | Last echo search: `{ signature, state: "queued" \| "done", at }`, where the signature is the requirement version plus the removed values (`v3:1,00,000`), so echo search runs once per version. A search left `queued` (or partial) for 15 minutes is queued again by the next trigger | Issue trigger / code webhook (`operations/refresh-issue.ts`), echo worker (`operations/scan-echoes.ts`) |
| `feedback:{projectKey}` | Last 50 "Not relevant here" entries: `{ id, rule, from, to, by, at, issueId, issueKey, undone? }` | Panel rule feedback and its undo (`operations/rule-feedback.ts`) |
| `prefs:{accountId}` | One user's panel preferences: `{ role?, tourDoneAt? }` (the view they picked: `qa`, `product`, `dev` or `release`; when they finished or skipped the first-run tour) | Panel "View as" and the tour buttons, for the signed-in user only (`operations/panel-preferences.ts`, `adapters/storage/panel-prefs.ts`) |
| `graph:{issueId}` | Teamwork Graph cross-check state (T-0408/T-1206): `{ checkedAt, deployments: [{ state?, at?, commits? }] }`, newest 10 deployments, no names or links. `commits` contains the hashes returned by a registered deployment membership query when configured. `checkedAt` throttles the graph to once per 2 minutes per issue | Panel and Rovo reads as the user (`operations/graph-cross-check.ts`, `adapters/storage/graph-checks.ts`); read by every re-assessment for R17 (`operations/refresh-issue.ts`) |
| `graph-connection` | Teamwork Graph connector connection (T-1502): `{ connectionId }`, set when an org admin connects ChangeGuard under Connected apps → ChangeGuard → Connections, removed on disconnect. Absent = nothing is published | Connector `onConnectionChange` (`features/tracking/graph-connector.ts` → `operations/publish-finding.ts`, `adapters/storage/graph-publish.ts`) |
| `graph-published:{issueId}` | One per finding in the graph (T-1502, at most 200): `{ issueKey, projectKey, fingerprint, firstAt, at, sequence }`. `fingerprint` is SHA-256 of connection + finding (roles, state, causes, band, score, version, newest commit) + sorted readers, so an unchanged finding is never rewritten; `sequence` is the last `updateSequenceNumber` sent. No text and no reader list | Background re-assessment (`operations/refresh-issue.ts` → `operations/publish-finding.ts`) and the hourly sweep (`graphPublishSweep`) |
| `code:repos` | Code connection health (T-1301): per repository (`workspace/repo`, at most 20, oldest delivery dropped) `{ repo, host, firstSeenAt, lastDeliveryAt, deliveries, recent: [{ sha, at, linked }] }` with the last 50 non-merge commits, each marked linked (named a tracked issue, or confirmed from a suggestion) or not (`core/code/connection-health.ts`) | Code webhook (`operations/record-code-event.ts` → `operations/code-connection.ts`), confirmed suggestions (`operations/decide-link.ts`) |
| `code:unlinked` | Last 50 commits and PRs that named no tracked issue (`StoredUnlinked`: repo, host, sha, time, first line of the message or PR title ≤ 300 chars, branch, author, ≤ 30 files, PR description ≤ 1000 chars, code-host URL, PR id/state/action). Install-wide; a commit already counted as linked is never added, and it leaves the list once linked or confirmed | Code webhook; confirmed suggestions remove their item |
| `code:links:{projectKey}` | Link suggestion decisions: `rejected` (`"{sha}|{issueKey}"` for a commit, `"{sha}#{prId}|{issueKey}"` for a PR, last 200) and `confirmed` (`{ repo, sha, prId?, issueKey, by, at }`, last 200) | Project page "Confirm link" / "Not this issue" (`operations/decide-link.ts`) |
| `code:areas:{projectKey}` | Component-to-code map (T-1303): component → area (`{repo name}/{folder ≤ 4 levels}/`) → files seen, at most 30 components × 20 areas (`core/code/code-areas.ts`) | Code webhook (files of commits linked to an issue, under the issue's components), confirmed suggestions |
| `demo:{projectKey}` | In-app demo data progress (T-1602): `{ by, startedAt, done: [step ids], issues: { role → { id, key } }, choices: { storyType, testType, linkType, testsRecognised }, acInDescription?, runningUntil?, completedAt?, pushes }`. A finished step is never run again, so a second "Use demo data" creates nothing and a run cut short carries on; `runningUntil` (30 s) stops two runs at once and tells the issue trigger to skip demo issues; `signOffs?` (`{ role, kind, version, at }`) and `reasonVersion?` let the last step put back what a concurrent save lost | Project page Demo tab, project admins only (`operations/use-demo-data.ts`, `operations/simulate-push.ts`) |
| `design:{issueId}` | Tracked design docs (T-1201): up to 10 `DesignDoc { ref, kind: page\|file, title, url?, base?, versions: [{ version, at, sha?, by? }] }` (≤ 20 versions each). `ref` is the Confluence page id or `file:<path>` | Design sync on panel open, refresh (triggers, webhook, sign-off) and "Link page" (`operations/sync-design-docs.ts`) |

**Issue record**

```json
{
  "issueKey": "PAY-102",
  "versions": [
    { "v": 3, "hash": "9f2c…", "capturedAt": "2026-12-15T10:42:00Z",
      "by": "accountId", "reason": "Compliance asked for a lower cap", "coalescedSaves": 3,
      "fields": { "summary": "…", "description": "…" },
      "acItems": [ { "id": "AC-1", "text": "…" }, { "id": "AC-2", "text": "…" } ],
      "diffFromPrevious": [ { "field": "description", "class": "material",
        "numbers": ["100000 → 50000"], "conditions": ["+exempt"] } ] }
  ],
  "code": {
    "source": "bitbucket",
    "prs": [ { "id": 41, "title": "PAY-102 transaction limit", "state": "OPEN",
               "headSha": "a1b2c3", "files": ["src/payment/LimitValidator.java", "web/checkout/limit.ts"] } ],
    "events": [ { "at": "2026-12-13T15:20:00Z", "type": "push", "sha": "a1b2c3",
                  "author": "accountId", "files": ["src/payment/LimitValidator.java"],
                  "class": "material", "highRisk": true } ],
    "lastSyncedAt": "2026-12-15T10:43:10Z"
  },
  "evidence": [
    { "id": "e1", "kind": "dev-start", "by": "accountId", "at": "2026-12-12T09:10:00Z",
      "version": 1, "codeBaseline": { "shas": [], "prs": [] },
      "source": "status:In Progress", "state": "superseded",
      "supersededBy": { "id": "e3", "at": "…", "prior": "valid" } },
    { "id": "e2", "kind": "qa", "by": "accountId", "at": "2026-12-14T16:05:00Z",
      "version": 2, "codeBaseline": { "shas": ["a1b2c3"], "prs": [ { "id": 41, "headSha": "a1b2c3" } ] },
      "source": "status:QA Approved", "state": "stale",
      "staleCause": "requirement", "staleSince": { "version": 3 } }
  ],
  "assessment": { "version": 3, "score": 94, "band": "Critical", "drift": ["requirement"],
    "rules": [ { "id": "R1", "points": 25, "reason": "QA approval on v2 predates this change" } ],
    "impact": [ { "kind": "test", "key": "PAY-110", "covers": ["AC-1"], "action": "Retest" },
                { "kind": "file", "path": "src/payment/LimitValidator.java", "pr": 41, "action": "Review" } ],
    "echoes": [ { "kind": "issue", "key": "PAY-130", "value": "1,00,000", "line": "…" },
                { "kind": "page", "title": "Payment limits spec", "value": "1,00,000" } ] },
  "audit": [ { "at": "…", "type": "version", "detail": "v3 recorded (3 saves merged)" } ],
  "lastHistoryId": "10235"
}
```

**Evidence lifecycle fields:** a dismissal is stored as `dismissal: { by, at, reason, version, prior }`. It covers changes up to `version` and `at`, so the same change does not make the evidence stale again, and `prior` (the stale state, cause and since) lets it be undone. Newer evidence in the same role sets `supersededBy: { id, at, prior }` on the older one, so a re-approval can be undone (`core/evidence/lifecycle.ts`).

**Project page (T-1101, T-1102, T-1105, T-1106):** `operations/get-release-readiness.ts` runs one JQL search as the user, `project = "KEY" AND changeguardStale = "true"` (enhanced search `POST /rest/api/3/search/jql`, up to 300 issues, `adapters/jira/search.ts`), plus the project's versions, then reads each hit's stored record (20 at a time). The record decides: an issue whose property says stale but whose record no longer does is left out, so the page matches the panel. It never re-assesses. Cards: one per unreleased, unarchived fix version, counting **stale sign-offs** (state `stale`; "possibly stale" is not counted) by cause, by role and by the issue's band, e.g. "Release 2.4: 3 stale approvals (2 requirement, 1 code), 2 Critical, 1 High". The table lists one row per issue (roles, kinds of change, score and band, newest story version or material commit, the latest reason, assignee) with filters for version, band, role and kind of change; each key links to `/browse/KEY`. History (`features/project-page/audit-model.ts`) is built from the record: versions and reasons, every sign-off with the code it covered and its state, dismissals, and audit entries other than `version`/`evidence`/`reapproval` (which the structured data already tells); the resolver reads the issue as the user first. CSV export (`operations/get-version-export.ts` + `features/project-page/export-csv.ts`): `project = "KEY" AND fixVersion = "NAME"` as the user (up to 500 issues), one row per sign-off and one row for an issue with none; RFC 4180 quoting, CRLF, and cells starting with `= + - @` are prefixed with `'`. UI Kit has no file download, so the page shows the CSV in a code block to copy into `changeguard-audit-<version>.csv`.

**Release sign-off pack and release notes (T-1204, T-1205; FR-39, FR-40):** both read the same `getVersionExport` data as the CSV export (fix version JQL as the user, up to 500 issues, stored records). The sign-off pack (`features/project-page/release-pack.ts`) is CSV only, one row per issue: ready for release (an approval exists and no sign-off is stale or possibly stale), the approved story version (newest non-replaced QA sign-off, else Product, else UAT), current version, who approved and when, the code QA tested, every current sign-off with its state, tests to rerun (from the stored impact set), the design page version (design-review sign-off), what changed since sign-off, score and band. It reuses the audit export's CSV writer and is shown as copyable text named `changeguard-signoffs-<version>.csv`. A Confluence page is not offered: the app has no Confluence scopes, and adding `write:confluence-content` would need `forge install --upgrade`. The release notes draft (`features/project-page/release-notes.ts`) lists each issue with its current story version and the reasons given for its story versions, then "Check before publishing" for issues with out-of-date sign-offs. The user edits it in a text area and "Get final text" shows the edited text to copy; ChangeGuard writes nothing to Jira (no comment, no version description).

**Release gate (T-1104, FR-25):** `features/release-gate/validator.ts` receives `{ issue: { id, key }, transition: { to: { id } } }` and returns `{ result, errorMessage }` from `operations/check-release-gate.ts`. It reads `config:{projectKey}` (project key from the issue key), the issue record and any override from storage; when the gate is on and the record has a stale sign-off with band High or Critical (`core/gate/release-gate.ts`), and no override covers the current version and those sign-offs, it compares the transition id against stored project workflow status ids and blocks with "ChangeGuard: QA sign-off covers v2 at a1b2c3, but the requirement is now v3 and 2 commits have landed since. Re-approve or dismiss first." An admin save resolves target status ids via `GET /rest/api/3/project/{projectKey}/statuses` as the admin and rejects unavailable target names. Legacy name-only gate settings use the original `GET /rest/api/3/status/{id}` until saved again. Status ids are captured when an admin saves: a status with the target name added to a workflow later is not gated until the settings are saved again. It fails open (allows and logs) if storage or the legacy lookup cannot answer. Overrides are given on the project page by a project admin (checked as the user with `ADMINISTER_PROJECTS`) when the settings allow them; a reason (1–500 characters) is required, the override is stored under `gateoverride:` and an `override` audit entry is added to the record. A later edit or newly stale sign-off needs a new override.

**Design docs (T-1201 to T-1203, FR-36 to FR-38, R16):**

- *Tracking* (`operations/sync-design-docs.ts`, pure merge in `core/design/design-docs.ts`): Confluence pages linked to the issue through Jira remote links (`GET /rest/api/3/issue/{id}/remotelink`; the page id is read from the link's `globalId` `…pageId=N` or the URL `/wiki/…/pages/N` or `?pageId=N`), each read with `GET /wiki/api/v2/pages/{id}` (`adapters/confluence/pages.ts`) for its title, version number and version time; a new version is stored only when the number grows. Repo files matching `**/*.puml`, `**/*.mmd`, `**/*.drawio`, `docs/architecture/**` (`DESIGN_FILE_PATTERNS`) are taken from the issue's code events (Bitbucket file lists come from the diffstat API), one version per commit that touched them, numbered 1, 2, 3 …, with the commit. All linked Confluence pages count as design docs. Stored under `design:{issueId}` (not in the issue record, so `core/types.ts` is unchanged). The sync runs in `refreshIssue` (triggers and webhook as the app, panel as the user) and on every panel open: a page edit sends Jira no event, so the open re-assesses when a doc version changed. Any read failure keeps the stored docs and is logged; a page that cannot be read (deleted or not visible) keeps its last stored version; a page whose link was removed is dropped.
- *Design review* (`design-review` role in the panel's sign-off picker, `SIGN_OFF_ROLES`): records the sign-off like the others and sets `Evidence.designDoc = { pageId: ref, version }` for the doc changed most recently (`primaryDoc`). A "Design Reviewed" status (default status map) also records a design review, without the doc binding.
- *Design drift* (`core/design/design-drift.ts`, applied in `core/assess.ts` with the requirement and code drift, earliest first): a doc version created after a dev-start, PR or QA sign-off (or after its "not material" dismissal) makes it **possibly stale** (amber, cause `design`); after a design review it makes the review **stale** (cause `design`). A material story change after the design review makes it stale through the normal requirement drift, and every tracked doc is listed in the impact set as `design` / "Update". Code changes alone never make a design review stale; a commit that touches a repo design file is a design change. R16 fires with the reason worded per change, e.g. `"Limits design" changed (v3 → v4) after QA sign-off` or `The story changed after design review (v1 → v2); update the design`. Product and UAT sign-offs are not affected by design changes.
- *Panel card* (`features/issue-panel/ui/DesignDocs.tsx`, model `design-model.ts`; resolver `getDesignDocs`): each doc with its page version (or number of changes and last commit), and "Changed after the QA sign-off (v3 → v4)" with a link to Confluence's compare page `{base}/pages/diffpagesbyversion.action?pageId=N&selectedPageVersions=3&selectedPageVersions=4`.
- *Suggestions* (`operations/suggest-design-docs.ts`, pure `core/design/suggest-query.ts`; resolver `suggestDesignDocs`), offered while no page is linked: one CQL search as the user, `type = page AND (text ~ "PAY-2" OR text ~ "<epic key>" OR title ~ "<component>" … OR title ~ "<summary keyword>" …) ORDER BY lastmodified DESC` (`GET /wiki/rest/api/search`, 25 results; values escaped as CQL strings; keywords are 4+ letter non-stop words, up to 4 from the summary and 2 from the epic), ranked by design-like title, keyword and component matches, without linked pages, top 5. *Link page* (resolver `linkDesignDoc`, after a confirmation dialog): reads the page as the user (so only a visible page can be linked), then adds a Jira remote link as the user with `globalId` `changeguard:confluence-page:{id}` and relationship "design doc" (`POST /rest/api/3/issue/{id}/remotelink`, `write:jira-work`). Idempotent: an existing link to the page is reused and Jira updates a link with the same `globalId`. A `remediation` audit entry names the page, and the issue is re-assessed.

**Panel actions (T-0503, T-0805):** "Sign off this version" / "Re-approve current state" records evidence with `source: "button"` as the signed-in user (resolver context `accountId`, never the payload) on the current version and code baseline, then re-assesses; it is idempotent per version + code baseline + role + user (`operations/sign-off-version.ts`). "Why did this change?" stores the reason on `Version.reason` and adds a `version` audit entry; History also shows each version's reason (`operations/save-change-reason.ts`). "Notify QA" / "Ask QA to retest" runs only after the user confirms in a dialog: it adds one Jira comment as the user (asUser, `write:jira-work`) that mentions the stale approvers and gives the cause and reason, records a `remediation` audit entry, and is idempotent per version + code baseline through `notified:{issueId}` (`operations/notify-approvers.ts`). The editor nudge shows to the author of the current version while a sign-off is stale because of the requirement; the committer nudge shows to the author (Bitbucket `account_id`) of a material commit after a sign-off that is stale because of code.

**Panel actions (T-1001 to T-1003, T-0603, T-0903, T-0904):** all run as the signed-in user (resolver context, never the payload); each one that writes to Jira runs only after the user confirms in a dialog.

- *Create retest tasks* (`operations/create-remediation-tasks.ts`, `createRemediationTasks(deps, { issueId, confirm: true, accountId? })`, shared with the Rovo/MCP action): one Jira `Task` per test in the impact set that the user can see, in the story's project, with summary "Retest PAY-110 for PAY-102 v3" and an ADF description of why, then an issue link of type `Relates` to the story (`adapters/jira/tasks.ts`, `write:jira-work`). Idempotent per requirement version + code state through `remediation:{issueId}`: each created task is remembered before it is linked, so a second click creates nothing and a retry after a partial failure creates only the missing tasks. A `remediation` audit entry lists the tasks. The audit entry is appended to the stored record, never to the user-filtered copy.
- *Demo data* (T-1602, FR-5, FR-35; project page Demo tab, project admins only, checked on the server with `mypermissions`): `operations/use-demo-data.ts` runs, after the user confirms and as the user (`adapters/jira/demo-issues.ts`: `GET /project/{key}`, `GET /issueLinkType`, `POST /issue`, `PUT /issue/{key}`, `POST /issueLink`; `read:jira-work` + `write:jira-work` only), a fixed list of steps: create the 8 demo issues (label `changeguard-demo`; Story/Task and a "Test" type or test link type when the site has them, else `Relates`), set the AC field (or put the AC in the description if the field refuses), then replay worked example A with `recordRequirementChange`, `signOffVersion` (dev start on v1, QA on v2), two description edits and `saveChangeReason`, and worked example B's approved code and QA sign-off. Echo search is queued for the v3 change like on the background paths. Each finished step is stored in `demo:{projectKey}`; a run stops starting steps after 10 s and the UI calls again, and its lock (`runningUntil`) lasts 30 s, so a run killed by the resolver time limit blocks the next click for at most 30 s. Before creating an issue, a step searches `project = "KEY" AND labels = "changeguard-demo" AND summary ~ "<summary words>"` and reuses an exact summary match, so a run killed between the create and the save does not create a duplicate (search results can lag a few seconds). *Race with the issue trigger:* the demo edits as the user, so the manifest's `ignoreSelf` filter does not drop those events, and the trigger's plain read-modify-write save could overwrite the demo's sign-offs. Two guards: (a) while `runningUntil` is in the future, the issue trigger (`operations/demo-guard.ts`) skips issues the run created or that carry the `changeguard-demo` label (labels from the event payload when present, else one issue read as the app; nothing is read when no demo is running); (b) the last step (`verify`) re-records the limit and rounding stories, puts back any of the demo's sign-offs that are missing on their version (`restoreSignOff`: same person, role and version, at the original time and code; nothing when present or when a later sign-off in that role exists) and saves the change reason again (idempotent). Forge KVS transactions only take conditions on Custom Entities, so `records.save` has no version check. `operations/simulate-push.ts` ("Simulate a push") builds a push for the rounding story (repo `demo/payment-service`, branch `{KEY}-rounding`, `[simulated]` in the message, files under `src/payment/`, commit ids from SHA-256 of project/issue/push number, delivery id `changeguard-demo:…`) and passes it to `recordCodeDelivery`, the operation behind the code webhook, without any HTTP call. Deliveries whose id starts with `changeguard-demo:` (`isDemoDelivery`) update the issue records only: they are never noted as repository activity (`code:repos` health, `code:unlinked`, `code:areas`) and never post the severity-policy comment. Demo texts live in `src/shared/config/demo-content.ts`, shared with `scripts/seed/plan.ts`.
- *Request re-approval* reuses `notifyApprovers` (T-0805): the same ADF comment with @mentions, drift summary and the editor's reason. The panel hides it while the editor/committer nudge already offers it. The comment builder and the once-per-drift guard live in `operations/stale-comment.ts`, shared with the severity policy.
- *Mark as not material* (`operations/review-decisions.ts`): reason required (one line, ≤ 300 chars); every stale or "check" sign-off is dismissed with core `dismiss` at the current version and time, a `dismissal` audit entry is written, and the issue is re-assessed (the property follows). *Undo "not material"* reverses the latest decision with core `undoDismissal` (`undo` entry). *Undo re-approval* removes the latest button sign-off that replaced a stale one with core `undoEvidence`, restoring the stale sign-off (`undo` entry). Each undo is offered to, and allowed for, only the person who made the decision.
- *Not relevant here* on each fired rule (`operations/rule-feedback.ts`): lowers that rule's weight in `config:{projectKey}` by 0.25 (floor 0) through `validateProjectSettings`, logs it in `feedback:{projectKey}` and as a `rule-feedback` audit entry on the issue, and re-assesses the issue so the score drops at once. Allowed only when the user can edit the issue or administer the project, checked on the server as the user (`GET /rest/api/3/mypermissions?issueId=…&permissions=EDIT_ISSUES,ADMINISTER_PROJECTS`, `read:jira-work`; fails closed). Undo (by the same person) adds the step back (cap 2), marks the entry undone and logs an `undo` entry.
- *Severity policy* (FR-21, `operations/severity-policy.ts`): Low → panel only; Medium → + the JQL flag; High/Critical → + one comment mentioning the stale approvers. `refreshIssue` applies it only when the caller is a background path (issue trigger, code webhook: `productionDeps('app')` sets `autoNotify`), so the comment is written as the app, never from the panel. It shares `notified:{issueId}` with "Request re-approval", so repeating an edit or a re-delivered event adds no second comment. Because CLAUDE.md requires a user's confirmation before Jira writes, the automatic comment is behind the project setting `autoCommentHighRisk`, **off by default**; until a project admin switches it on in ChangeGuard project settings under Notifications, High/Critical behave like Medium. (The issue property still sets `stale` for every band, so the JQL flag is not suppressed for Low.)
- *Ready-made filters* (FR-49, `operations/saved-filters.ts`): "Stale approvals" = `project = KEY AND changeguardStale = "true" ORDER BY changeguardRisk DESC`, "Code changed after QA" = `project = KEY AND changeguardQaCodeStale = "true" ORDER BY changeguardRisk DESC`. The dedicated QA flag uses the current stale QA sign-off and material code drift, including code changes after a requirement-caused stale QA sign-off. The panel shows the JQL to paste into a board quick filter, and *Save as filter* creates a Jira filter owned by the user (`POST /rest/api/3/filter`, `write:jira-work`) after confirmation; if the user already owns a filter with that name it is returned instead. Saving the exact previous built-in code query updates it in place; custom JQL is preserved. The project key is checked against `^[A-Z][A-Z0-9_]*$` before it goes into JQL.

**Hierarchy propagation (T-0506, FR-16):** when the issue trigger records a new or merged version of an **Epic** (issue type name, any case) whose change from the previous version is material, `operations/propagate-epic-change.ts` searches its children as the app (`parent = "KEY"`, falling back to `"Epic Link" = "KEY"` if that query fails; up to 100) and, for each child ChangeGuard already tracks, marks every `valid` sign-off given before the epic version's `capturedAt` as `possibly-stale` with `staleCause: "requirement"` and `staleSince: { at }` (`core/evidence/propagation.ts`). It writes only the child's stored record plus a `stale` audit entry ("QA sign-off may be out of date: epic PAY-1 changed (v3)"); it writes nothing to Jira and does not re-score the child. Idempotent per epic version: stale, already amber and superseded sign-offs are left alone, and a sign-off dismissed as "not material" after the epic change stays valid until a later epic version. A failure is logged and never fails the epic's own trigger. Only `productionDeps('app')` sets `TrackingDeps.hierarchy`, so the panel's catch-up path never propagates. A child's amber sign-off with cause `requirement` always comes from its parent (its own story changes make sign-offs fully stale, and design changes use cause `design`); the panel shows it as "may be out of date" with the "parent item changed" sentence, the timeline marks it "check", and "Mark as not material" or a re-approval clears it. Possibly-stale sign-offs are not counted in `changeguardStale` or the project page's stale counts.

**Panel view and usability (T-0806, T-0807, T-1004, T-0804):**

- *Role-aware default tab* (`features/issue-panel/role.ts`): the viewer's role comes from their newest activity on the issue: their sign-offs (QA/UAT → QA, product/design review → product owner, dev start/PR → developer), the story versions they made (product owner) and the commits they authored (developer, when the code host gave an Atlassian account id). Same time: sign-off before edit before commit. A view picked with "View as" (stored in `prefs:{accountId}`) wins; "Automatic" clears it. Tabs open on QA → Impact (the retest plan), product owner → What changed, developer → Code, release manager → Risk plus a button that opens the ChangeGuard project page (`router.navigate({ target: "module", moduleKey: "changeguard-project", projectKey })`). With no activity and no choice the panel opens on What changed. Every tab stays available; the tabs are controlled, so a new choice moves them.
- *Accessibility* (`STATUS_MARK` in the view model, `ui/Timeline.tsx`): every status has a word and an icon as well as a colour (headline icon + word, timeline cells "v3 · changed", "QA · stale", "QA · check", "QA · current", high-risk paths with a warning icon); colours are Atlassian design tokens only (`color.icon.*`, `color.background.danger`), so Jira's dark theme applies; only UI Kit components are used, so everything is reachable with Tab/Shift+Tab, Enter/Space, the arrow keys in the tabs and Escape in dialogs.
- *First-run tour*: four short steps at the top of the panel (Back / Next / Done, "Skip tour"); finishing or skipping stores `tourDoneAt` for that user; "Show the tour again" clears it. Without a signed-in user, or if preferences cannot be read, the tour is hidden and the view is automatic.
- *Draft test updates* (FR-24): shown once the story has more than one version with text to compare. It calls `rovo.open({ type: "forge", agentKey: "changeguard-agent", agentName: "ChangeGuard", prompt })` from `@forge/bridge` with a prepared request to draft Given/When/Then tests for the changed criteria (the agent then calls the `draftTestUpdates` action). If `rovo.isEnabled()` is false or the open fails, the panel shows the request in a code block to paste into Rovo chat. No new scope.
- *Numbers changed* in What changed show the numbers as the story writes them ("1,00,000 → 50,000", "2.5% → 3%") from `writtenNumberPairs` in `core/requirement/numbers.ts`; a number written with a multiplier ("1 lakh") shows its full value.

**Limits we hold ourselves to:** last 20 versions, last 50 code events, last 50 audit events and at most 10 echoes per issue. Field text is stored in full only for the latest version and each version with evidence, and file lists are capped at 100 paths per PR. Versions that have evidence are always kept, even beyond the last 20, because they are the diff baseline; the rest of the 20 are the most recent. This keeps every record well below the store's per-value size limit (240 KiB; check the current figure in the Forge storage docs). A record that is still too large after capping is refused with an error rather than silently cut (`adapters/storage/records.ts`).

**Issue property `changeguard`** holds `{ stale: true, risk: 94, band: "Critical", staleRoles: ["QA"], drift: ["requirement"], qaCodeStale: "false" }`. A `jira:entityProperty` module indexes it, so JQL works without extra UI: `changeguardStale = "true" AND fixVersion = 2.4`, or `changeguardDrift = "code"`.

**Data residency:** nothing leaves Atlassian's platform. Code is read as metadata only (commit ids, messages, file paths, times). The app holds no personal data beyond Atlassian account ids and the change reasons users type.

---

## Change detection and risk engine

The engine is deterministic code, not an LLM: the same change always gives the same class, score and reasons. That makes it free to run on every edit and push, testable with unit tests, and easy for an auditor to trust. Rovo adds natural-language explanation and test drafts on top, when asked.

### Requirement side

**Step 1: coalesce.** If the previous version was written by the same editor less than 10 minutes ago and has no evidence bound to it, the new snapshot replaces it instead of creating a new version. The diff is always computed against the last version that has evidence.

**Step 0: read the history in Jira's order.** Triggers can run late, after later edits have already landed. So each run reads the issue's changelog *before* its fields and handles only the entries after `lastHistoryId`. The editor of a version is the author of the latest tracked-field edit in that history. A sign-off that a tracked-field edit followed in the same batch is bound to the version stored before the run, then the current text becomes a new version. Any edits between that version and the sign-off are therefore counted as after it: it errs towards "stale", never towards a missed change. Any status change in the batch ends the merge window, and a save by an unknown editor (the panel noticed the change first) is never merged. With no history yet (first sight, or a record from before this rule), the event's own changelog is used. The high-water mark then moves only to the event's own entry, so sign-offs still queued behind it are read later. Each sign-off stores the `historyId` it came from and is recorded once. Once a record has a mark, a failed history read throws so the trigger retries. If the history grew between the history read and the field read, every sign-off in the batch counts as edited after. The changelog endpoint gives at most 100 entries a page, oldest first, so the read pages back from the newest page until it reaches `lastHistoryId` (at most 5 pages, `HISTORY_MAX_PAGES`); if the cap is hit, an audit note says older changes could not be read and that run never merges. A version's `capturedAt` is the Jira time of the latest tracked-field edit in the history (never earlier than the version before), not the run time; with no history it is the run time. The merge window also stays closed across runs: a save never merges into the latest version when any status change in the history is at or after that version's time, or when the history read does not reach back that far. A sign-off's code snapshot is the code as of the sign-off's own time (`captureBaseline(code, at)`): the newest commit per branch at or before it, each PR's head from its newest opened/updated event by then, PRs opened or moved only later left out, so a push between a sign-off and a late trigger counts as new code. Code event times are commit/PR times, not delivery times (`CodeEvent` has no delivery field). Two conservative rules cover a commit authored before a sign-off but pushed after it: (1) for a sign-off read late, when the record's `code.lastSyncedAt` is after the sign-off, events timed within `LATE_PUSH_WINDOW_MS` (24 h) before it are left out of its snapshot (`captureBaseline(code, at, window)`); (2) in Step 7, an event not in the snapshot that is newer than the snapshot's head of the same branch counts as after the sign-off, whatever its time (not after a "not material" dismissal, which accepted the code up to its time). A late push of a commit on a branch the snapshot has no head for, timed before the sign-off, is still missed.

**Step 2: normalise.** Description and acceptance criteria arrive as Atlassian Document Format and are flattened to plain text, one line per paragraph or list item. Acceptance criteria are split into items: one per list item, or one per Given/When/Then block. Each new item is matched to the most similar old item (60% similarity or more keeps the id), and unmatched items get new ids. Multi-value fields become sorted lists.

**Step 3: diff.** A line-level diff per field and per AC item, then a word-level diff inside changed lines.

**Step 4: classify each changed field or AC item.**

1. Equal after lower-casing and removing whitespace and punctuation (with the same numbers, so 1.5% → 15% is not cosmetic) → *cosmetic*. A spelling fix is also cosmetic: the same words in the same order except at most two words of five or more letters that are each one edit apart ("dialy" → "daily"), checked only when rules 2–4 find nothing.
2. The set of numbers differs (handles ₹1,00,000 and 100,000, %, currency and units) → *material*.
3. A condition word was added or removed (if, unless, except, exempt, only, not, at least, at most, maximum, minimum, within) → *material*.
4. Obligation strength changed (may / should ↔ must / shall) → *material*.
5. An AC item was added or removed, or components / fix versions changed → *material*.
6. Otherwise, word similarity of 90% or more → *editorial*; below 90% → *material*.

Priority and label changes are recorded but never make evidence stale.

**Step 5: find echoes.** For each removed number or condition phrase, search issues in the same project (JQL `text ~`, in both grouped and ungrouped number forms) and linked or same-space Confluence pages (CQL). Matches on the issue itself are excluded, and the list is capped at 10. Removed values come from the net change since the oldest live sign-off **and** from each version's own stored diff after it, minus numbers the current story holds again; a net comparison alone misses a value added and removed in between. The search job is queued with a 60-second delay, because Jira's text search lags a just-created or just-edited issue by a few seconds and a finished search is not repeated for the same version.

*Implemented (T-0703, T-0704):*
- *Values* (`core/impact/echo-values.ts`, pure): taken from the material changes the engine explains (since the oldest live sign-off; with no sign-off, the latest version's own diff). Removed numbers of three digits or more, searched in every form: as written, ungrouped and both groupings (`1,00,000`, `100000`, `100,000`). Removed condition words with up to three following words (`except on public holidays`) when that phrase is gone from the new text; `not` is skipped (a Jira stop word). At most 5 values per version.
- *Queue:* `refreshIssue` on a background path (issue trigger, code webhook; `deps.echoes`) computes the values; when version + values differ from `echoscan:{issueId}` it pushes one job to the `echo-scan` Forge async-event queue (`adapters/queue/echo-queue.ts`). The `echo-consumer` module runs `features/tracking/echo-worker.ts` → `operations/scan-echoes.ts` (60 s function timeout, 20 s search budget). A queue failure is logged and never fails the trigger.
- *Search, as the app:* per value, one enhanced JQL search (`POST /rest/api/3/search/jql`, `read:jira-work`, `adapters/jira/text-search.ts`): `project = "PAY" AND issuekey != "PAY-102" AND (text ~ "\"1,00,000\"" OR text ~ "\"100000\"" OR text ~ "\"100,000\"")`, 20 hits, with summary, description and the AC field. Confluence (`adapters/confluence/cql.ts`, `type = page AND (text ~ "\"1,00,000\"" OR …)`) is built but **off** (`ECHO_SEARCH_CONFLUENCE` in `shared/config/defaults.ts`) until the manifest has a Confluence search scope; while off it finds nothing and makes no call.
- *Check and store:* a hit is kept only when its text really still holds the value (`matchedLine`: whole numbers compared by value, phrases on word boundaries), which also removes Jira's loose or stemmed matches; the line is stored (≤ 200 characters). The issue itself is excluded, one echo per issue or page, capped at 10, stored on `assessment.echoes` through `refreshIssue(…, { echoes })`, which re-scores (R11). The job is skipped when a newer version exists or the values changed. Later assessments keep an echo only while its value is still removed (`keepCurrentEchoes`), so a re-approval on the new version clears them. Readers (panel, Rovo `findEchoes`, MCP) only read stored echoes and drop issues the user cannot see.

### Code side

**Step 6: link.** A commit, branch or PR belongs to the issue when the issue key appears in the branch name, commit message or PR title. This is the convention Jira's development integration already uses. Exception (Dec 19): the push that *creates* a branch also lists older commits of the parent branch, so on that push only commits whose message names a key are linked; the rest go to the link suggestions. Later pushes to the branch link through its name.

**Step 7: classify each code event after a piece of evidence.** A PR opened/updated/merged event carries no file list of its own; when another event of the same commit (usually the push, which can arrive two seconds later) has files, those files are used for its class, for Step 8's "Review" files and in the Code tab (Dec 19).

1. All files touched match the minor-path patterns (defaults: `test/`, `tests/`, `__tests__/`, `*.test.*`, `*.spec.*`, `docs/`, `*.md`, CI configuration files) → *minor*. It is recorded, but evidence stays valid.
2. Otherwise → *material*, which makes QA, product and UAT evidence taken before it stale.
3. Any touched file matching the high-risk patterns (none by default; for example `src/payment/**` or `db/migrations/**`) is flagged for R14.

A merge of a PR whose head commit equals the code baseline that QA approved is *not* drift: QA tested exactly that code. "After" means a later event time, or (without a dismissal) newer than the approved head of the same branch: a commit pushed after the sign-off can carry an earlier commit time (see Step 0).

**Step 8: implementation built against an older requirement.** If a PR linked to the issue was merged while the requirement was at version N, and the requirement is now material-changed beyond N, the files of that PR join the impact set as "Review", and R15 fires. *(Implemented, T-0702: `core/assess.ts` finds `pr-merged` events, takes the version current at the merge time, keeps one entry per PR, and passes them to `buildImpactSet` as `mergedOnOlderVersion`. Their files (the PR's stored list, plus the merge event's files) come first among the file items, action "Review"; they are listed even when no other links were read.)*

**Code connection (T-1301 to T-1303, FR-42 to FR-44).** The webhook operation also does three pieces of bookkeeping, outside the issue records and never failing the delivery (errors are logged):

- *Health.* Every accepted push or PR delivery updates `code:repos` for its repository: last delivery time, delivery count, and each non-merge commit marked linked or unlinked. The project page's "Code connection" tab shows connected (a delivery in the last 7 days), each repository's share of recent commits that name an issue, and the overall share against the PRD's 90% target. The setup steps show the web trigger URL (`webTrigger.getUrl('code-webhook')`, read only for project admins) followed by `?token=<URL token>`: the token itself is never read or shown; the page says it is the `WEBHOOK_URL_TOKEN` Forge variable.
- *Unlinked commits and PRs.* Commits that named no tracked issue (and PRs whose branch and title named none) go to `code:unlinked`. On Bitbucket, their file lists are fetched within the same 20-lookup budget, after the linked commits. On the project page, `operations/get-code-connection.ts` searches candidate issues **as the user** (`project = "PAY" AND (statusCategory != Done OR updated >= -14d) ORDER BY updated DESC`, 50 issues, with assignee account id and status category), reads their records, and scores each unlinked change with the five signals of `core/code/link-inference.ts`: branch pattern (`feature/118-x`, `pay118`, `pay_118`, or two summary words) 35 points, PR description names the issue 40, author is the assignee or started work on it while it is in progress (and after work started) 15, shared files with the issue's earlier commits/PRs 25, commit message resembles the summary 25. Confidence: high ≥ 60, medium ≥ 35, low ≥ 20; at most three suggestions per change, rejected pairs never shown. Only changes with a suggestion for an issue the viewer can open are shown.
- *Confirm / reject* (`operations/decide-link.ts`, as the user). Both need the user to open the issue and edit it or administer the project (`mypermissions`, EDIT_ISSUES / ADMINISTER_PROJECTS). Confirm adds a Jira remote link as the user (`POST /rest/api/3/issue/{key}/remotelink`, `write:jira-work`, `globalId` `changeguard:commit:{repo}:{sha}` or `changeguard:pr:{repo}:{id}`, so a repeat updates the same link), then applies the commit or PR to the issue's record exactly as a webhook naming the issue would (same `applyPush`/`applyPr`), adds a `code` audit entry by the user, re-assesses, learns the code areas, marks the commit linked in `code:repos`, removes it from `code:unlinked` and stores the decision. The permission check comes first, so `already` is only said to someone who may change the issue. A PR head and a commit can share an id, so the request carries the optional `prId` for a PR: confirm picks the PR with that id (or, without it, the commit), removes only that item from `code:unlinked` (`removeUnlinked(repo, sha, prId?)`), and stores `prId` on the decision. A repeated confirm returns `already` and changes nothing. If Jira refuses the remote link, nothing else changes. Reject stores the pair in `code:links:{projectKey}` (with `#prId` for a PR, so rejecting one never hides the other).
- *Component-to-code map.* For each issue a push links to, the files of its commits are counted under the issue's components (from the newest stored story version, else the raw Jira field) in `code:areas:{projectKey}`. On re-assessment (`refreshIssue`), an issue with **no** linked commits or PRs gets `likelyAreas` (areas seen at least twice for its components, top two) in its impact facts; `core/impact/impact-set.ts` adds them as `{ kind: 'file', path: 'payment-service/src/payment/', action: 'Check' }` items (no `pr`) only when no PR file is known. The full impact set is built only when a rule fired; with no rule fired, the impact set holds just the likely areas (Dec 19, so a new story with risk 0 still shows them). Opening the panel re-assesses when the likely areas differ from the stored ones, because learning from other issues' commits sends this issue no event. The golden fixtures pass no areas and are unchanged.

### Scoring

**Step 9: score.** The score is the sum of the points of every rule that fired, multiplied by each rule's project weight (default 1.0, lowered in steps of 0.25 by "Not relevant here" feedback) and capped at 100. If the only requirement change is editorial and there is no material code change, the score is capped at 20.

| Rule | Fires when | Points |
| --- | --- | --- |
| R1 | A QA approval is now stale (either cause) | 25 |
| R2 | A Product approval is now stale | 20 |
| R3 | A Tech or UAT approval is now stale | 15 |
| R4 | A number in the requirement changed | 20 |
| R5 | A condition or exception was added or removed | 15 |
| R6 | Acceptance criteria changed | 15 |
| R7 | Linked test issues exist (only tests covering changed AC items, when tests reference AC ids). A linked issue counts as a test when its issue type or the link type (as read from this issue) contains "test", or its title starts with "Test:" or "[Test]" (case-insensitive; for sites with no Test type or test link type), see `operations/issue-facts.ts` | 3 each, max 12 |
| R8 | Status is late-stage (In QA, QA Approved, Ready for Release, Done) | 10 |
| R9 | Fix version is an unreleased version | 5 |
| R10 | Requirement text grew by more than 30% and by at least 15 words (scope growth; the word minimum stops a short text that gains one sentence from tripping it) | 10 |
| R11 | A removed value still appears elsewhere (echoes) | 5 each, max 10 |
| R12 | Development had started on an earlier requirement version | 0 (informs the developer; does not change the score) |
| R13 | Material code change after QA, product or UAT evidence | 20 |
| R14 | That code change touches a high-risk path | 10 |
| R15 | Merged implementation was built against an older requirement version | 15 |
| R16 | A linked design document changed after development or QA evidence, or the requirement changed after design review | 10 |
| R17 | Deployed code includes commits not covered by the QA sign-off (deployment drift) | 20 |

*R17 (T-1206, `core/code/deploy-drift.ts`):* compares commits after the newest non-superseded QA sign-off (or its later "not material" dismissal) with that sign-off's code baseline and successful deployments. When a registered deployment membership query lists a commit, the rule reports confirmed membership. Without the membership query, deployment time provides possible membership and the rule says "Deployed code may include". An empty explicit membership list produces no inferred matches. The deployments come from the `graph:{issueId}` key, so triggers and the webhook (as the app) keep R17 without calling the graph. No deployments or no QA sign-off means R17 stays quiet.

These are starting weights for the pilot, and each project can tune them. Rules R7, R8, R9, R11 and R12 describe context and only count when at least one other rule fired, so an issue with no drift scores 0. Fired rules are listed with the drift rules first, then the context rules.

A linked issue counts as a **test** (R7, retest plan, retest tasks) when its issue type or its link type contains "test", or, on sites with neither, when its title starts with "Test:" or "[Test]" (`operations/issue-facts.ts`, Dec 18). The in-app demo data titles its tests this way, so it works on a plain site.

**Worked example A: requirement drift on PAY-102, "Implement payment transaction limit"**

- Version 1: development started ("In Progress").
- Version 2: QA approved through the "QA Approved" transition, at code baseline PR #41 (open) with head commit a1b2c3. Text: "Maximum transaction amount is ₹1,00,000."
- Version 3: the product owner edited it the next day in three quick saves (merged into one version), with the reason "Compliance asked for a lower cap". Text: "Maximum transaction amount is ₹50,000. Premium customers are exempt."
- The description is classed *material*: a number changed and a condition was added. There has been no code activity since QA, so there is no implementation drift. PR #41 is still open, so R15 does not fire, but its files join the impact set for review.

| Rule fired | Reason shown to the user | Points |
| --- | --- | --- |
| R1 | QA approval by the QA lead covers v2; v3 changed the requirement | 25 |
| R4 | Transaction limit changed from 1,00,000 to 50,000 | 20 |
| R5 | New exception added: premium customers are exempt | 15 |
| R7 | 3 linked tests (PAY-110, PAY-111, PAY-112) | 9 |
| R8 | Issue is in QA Approved | 10 |
| R9 | Fix version 2.4 is unreleased | 5 |
| R11 | "1,00,000" still appears in PAY-130 and the Payment limits spec | 10 |
| R12 | Development started on v1; the developer is notified | 0 |
| **Total** | **Critical** | **94** |

Impact set:
- 3 tests to retest
- 1 sub-task (backend validation) to review
- 1 dependent story (checkout UI limit message) to check
- 1 Confluence page (Payment limits spec) to update
- 2 code files from PR #41 to review: `src/payment/LimitValidator.java` and `web/checkout/limit.ts`

Echoes: PAY-130 and the Payment limits spec.

**Worked example B: implementation drift on PAY-118, "Round limit checks to two decimals"**

- QA approved v1 at code baseline PR #57, head commit d4e5f6. The requirement has not changed since.
- Afterwards a developer pushed commit 7a8b9c ("Refactor limit rounding"), touching `src/payment/Rounding.java` and `src/payment/LimitValidator.java`, and merged PR #57.
- This is a material code change (non-test files), and `src/payment/**` is a high-risk path in this project.

| Rule fired | Reason shown to the user | Points |
| --- | --- | --- |
| R1 | QA approval covers code d4e5f6; commit 7a8b9c landed after it | 25 |
| R13 | Material code change after QA sign-off (2 files) | 20 |
| R14 | Touches high-risk path `src/payment/` | 10 |
| R7 | 2 linked tests (PAY-119, PAY-120) | 6 |
| R8 | Issue is in QA Approved | 10 |
| R9 | Fix version 2.4 is unreleased | 5 |
| **Total** | **High** | **76** |

Recommended actions: retest PAY-119 and PAY-120 on the build that contains 7a8b9c, then re-approve on the new code baseline.

---

## Integrations

Every integration is a thin adapter over the same eight operations, so each surface costs an adapter, not a new feature.

**The eight shared operations**

| Operation | Input | Returns | Writes? |
| --- | --- | --- | --- |
| `getChangeImpact` | issue key | Stale evidence with cause, diff summary, code activity, impact set, score and rules | No |
| `listStaleApprovals` | project key, optional fix version, band and drift type | Issues with stale evidence, sorted by score, plus release readiness | No |
| `getRequirementHistory` | issue key | Versions with diffs, reasons and the evidence bound to each | No |
| `getCodeActivity` | issue key | Linked PRs and commits, each code baseline, and which events were material or minor | No |
| `getRetestPlan` | issue key | Ordered list of tests and checks, narrowed to changed AC items, with reasons | No |
| `findEchoes` | issue key | Issues and pages that still contain removed values | No |
| `draftTestUpdates` | issue key | Given/When/Then drafts for changed AC items (the Rovo agent writes the text from the diff) | No |
| `createRemediationTasks` | issue key | Keys of the created retest tasks and the re-approval comment | Yes |

**Rovo agent (bonus: Best Agents)**

- One `rovo:agent` module, "ChangeGuard", with a prompt that explains version-bound evidence and both kinds of drift, and tells the agent to cite issue keys, commit ids and rule ids.
- Each operation is a Rovo action backed by a Forge function. Read operations use the GET verb. `createRemediationTasks` uses CREATE, so Rovo asks the user to confirm.
- Because the actions are reusable modules, other Rovo agents can call them as tools.
- *Implemented (T-1401 to T-1403):* one file per operation in `src/operations/` (`get-change-impact.ts` adds `getChangeImpactReport`; `list-stale-approvals.ts`, `get-requirement-history.ts`, `get-code-activity.ts`, `get-retest-plan.ts`, `find-echoes.ts`, `draft-test-updates.ts`, `create-remediation-tasks.ts`), with shared pure shaping in `operations/citations.ts`. Each takes an issue key (or project key) and returns plain JSON with citations: issue keys (with `/browse/` links when the site URL is known from the action context), requirement versions, short commit ids, PR numbers and rule ids. Output field names avoid "evidence", "baseline" and "hash" (sign-offs carry `approvedVersion` and `approvedCode`).
- Handlers live in `src/features/agents/rovo-actions.ts`, one Forge function per action (`rovoImpact`, `rovoStale`, `rovoHistory`, `rovoCode`, `rovoRetest`, `rovoEchoes`, `rovoDraftTests`, `rovoRemediate`). Inputs are checked (`features/agents/inputs.ts`); an issue or project key may come from the issue the chat was opened on; the acting user comes from the function context only. All Jira calls are asUser. The agent prompt is `src/features/agents/prompt/prompt.txt`.
- `listStaleApprovals` runs `project = "PAY" AND changeguardStale = "true" [AND fixVersion = … AND changeguardBand = … AND changeguardDrift = …] ORDER BY changeguardRisk DESC` as the user (`POST /rest/api/3/search/jql`, at most 50 issues), then reads each stored record, keeps only issues stale now, and adds release readiness per unreleased fix version (`core/summary/readiness.ts`: counts by band, drift type and role; `blocking` = High + Critical).
- `getRetestPlan` orders the impact set (tests covering a changed AC item first) and lists tests that name only unchanged AC items under `notNeeded`; for code drift it names the newest material commit to retest on. `draftTestUpdates` returns the changed AC items and description text, before and after, from the oldest stale sign-off's version (or the previous version when nothing is stale); Rovo writes the Given/When/Then text.
- `createRemediationTasks` has a `confirmed` input on top of the CREATE verb: with `confirmed: false` it writes nothing and returns `wouldCreate`; the prompt tells the agent to set it only after the user says yes (MCP clients have no Rovo confirmation step). With `confirmed: true` it creates one Task per visible test in the retest plan (`POST /rest/api/3/issue`, issue type "Task"), links it "Relates" to the story and the test (`POST /rest/api/3/issueLink`), records a `remediation` audit entry, then runs `notifyApprovers` for the re-approval comment (optional input `notifyApprovers`, default true). Idempotent through `remediation:{issueId}`.

**MCP server (bonus: Best app with Atlassian MCP)**

- Exposes the eight operations as MCP tools (`analyze_change_impact`, `list_stale_approvals`, `get_requirement_history`, `get_code_activity`, `get_retest_plan`, `find_echoes`, `draft_test_updates`, `create_remediation_tasks`).
- An IDE agent can then check a ticket before a developer starts coding, or warn before they push to an approved story.
- Depends on confirming the Forge module for exposing an MCP server.
- *Implemented in the manifest (T-1404, live check pending):* one `rovo:mcp` module, key `changeguard-mcp`, whose `tools` are the eight action keys (`get-change-impact`, `list-stale-approvals`, … `create-remediation-tasks`); the tool names follow the action keys, not the snake_case names above. Off by default: a site admin enables it under Atlassian Administration → Apps → Connected apps; endpoint `https://mcp.atlassian.com/forge/<appId>`. `app.rovo` (tag, description, keywords) is required for `rovo:mcp` from Jan 5, 2027, but Forge CLI 14.2 rejects it; the block is in `manifest.yml` as a comment to enable after upgrading the CLI. The Forge tutorial warns that `asUser()` calls from third-party MCP clients can fail until the user has an app consent entry; the tools stay asUser (no permission bypass).

**Teamwork Graph (bonus: Best TWG integration)**

- Consume: owners, teams and related work for impact items and echoes, so the panel can say "notify the Checkout team (owner of PAY-130)".
- Write: publish ChangeGuard findings into the graph, so other tools can see that an approval is stale.
- Depends on the app being able to call the Teamwork Graph API on the site.
- *Implemented Dec 17 (T-0408, T-1206, T-1501; held for scope approval, live check pending):* `adapters/teamwork-graph/client.ts` calls `asUser().requestTeamworkGraph(query, variables, operationName)` (there is no asApp variant) with two curated fields: `jiraWorkItemDevelopmentArtifacts` (commits: `hash`, `message`, `createdAt`; PRs: `pullRequestId`, `title`, `status`; deployments: `state`, `lastUpdatedAt`, `environment.displayName`) and `atlassianTeamsBySpace` (`displayName`, `profileUrl`). Work item ARI `ari:cloud:jira:{cloudId}:issue/{issueId}`, space ARI `ari:cloud:jira:{cloudId}:project/{projectId}`; the cloud id comes from the resolver context (`context.cloudId`) or the action payload (`payload.context.cloudId`). Operation names are `changeguard_*` (the API requires `company_operation`); pages of 25, at most 4 pages; errors inside HTTP 200, HTTP errors and missing `data` throw `GraphUnavailable`.
  - *Cross-check* (`operations/graph-cross-check.ts`, called from `currentRecord`, so the panel and every issue-keyed Rovo action use it): commits the webhooks missed are added as material `push` events with unknown files (`core/code/graph-commits.ts`; known SHAs skipped, so it is idempotent), with one audit entry, then the issue is re-assessed. PRs are read but not merged into `code.prs` because the graph gives no head commit. Throttled per issue by `graph:{issueId}.checkedAt`.
  - *Teams* (`operations/owning-teams.ts`, `core/impact/owning-teams.ts`): the projects of the issue, its visible impact items and echoes (at most 4, project id looked up as the user) → teams linked to each project → "Notify the Checkout team: PAY-102 and CHK-7" in the panel and `teamsToTell` in the `get-change-impact` answer. Read fresh per request and never stored, because the graph filters by viewer.
  - *Dec 18 adapter follow-up:* the documented `jiraWorkItemDevelopmentArtifacts` query supplies deployment rows as well. Commit messages and URLs received from the graph are excluded from the shared issue record; hashes and timestamps are retained for baseline comparison. Project-team lookups tolerate an individual project failure. The graph can filter private repository objects differently for individual viewers, so publishing shared findings requires a separate permission design.
  - *Exact deployment membership:* in [TWG Labs](https://developer.atlassian.com/platform/teamwork-graph/persisted-cypher-queries/), a Forge app contributor can register `MATCH (deployment:ExternalDeployment {ari: $id})-[:external_deployment_has_external_commit]->(commit:ExternalCommit) RETURN commit` with `id` as a required ARI parameter. Set the returned query key in the Forge environment as `TEAMWORK_GRAPH_DEPLOYMENT_COMMITS_QUERY_KEY` and deploy. The adapter executes the query as the viewer, with the existing deployment and commit scopes. Confirm on a real linked successful deployment. The original source PRD describes confirmed membership; the implementation uses this configurable traversal and labels the time-based fallback as inferred.
  - *Publishing (T-1502, built Dec 18; live check pending):* the GraphQL read API is read-only, so findings are written through the [`graph:connector` module](https://developer.atlassian.com/platform/forge/manifest-reference/modules/teamwork-graph-connector/) and the official SDK `@forge/teamwork-graph` (`setObjects`, `deleteObjectsByExternalId`; the SDK always calls as the app). Connectors are available to apps installed in Jira ([limitations](https://developer.atlassian.com/platform/teamwork-graph/limitations-and-considerations/)).
    - *What is published* (`core/summary/graph-finding.ts`): one `atlassian:document` per issue with an out-of-date sign-off, external id `changeguard-finding-{issueId}`, title "PAY-8: QA sign-off out of date", plain text naming the roles, "stale" or "may be out of date", the kind of change (requirement, code, design) and the risk score and band, a link to the issue (site URL from `GET /rest/api/3/serverInfo`) and an `issueIdOrKeys` association with the issue id. No requirement text, page titles, commits, files or people. That is exactly what the issue panel shows anyone who can open the issue (the panel hides restricted page and issue citations but keeps the stale roles, causes and score), so the issue's browse permission is the right access model for it. Text lives in `copy.graphFinding`.
    - *Access* ([permissions](https://developer.atlassian.com/platform/teamwork-graph/permissions/), [principals](https://developer.atlassian.com/platform/teamwork-graph/connector-reference/object-types-connectors/common-properties-and-shapes/)): one access control listing `USER` principals by `atlassianAccountId` (native accounts need no user mapping), never `ATLASSIAN_WORKSPACE`. The list is the active Atlassian accounts that `GET /rest/api/3/user/viewissue/search?issueKey=` (as the app, `read:jira-user`) says can browse the issue, which applies project permissions and issue security. Jira only examines the first 1,000 site users, so large sites under-grant, never over-grant. Fail closed: no answer, no readers or more than 500 (the graph's principal limit) withdraws the finding or does not publish it.
    - *When*: only from the background paths (issue trigger, code webhook, echo worker: `TrackingDeps.publish` is set only by `productionDeps('app')`) after `refreshIssue` stores the assessment, plus an hourly `scheduledTrigger` (`graphPublishSweep`, 300 s) that revisits every published finding from stored records: refreshed readers (so lost access leaves within the hour), resolved sign-offs and deleted records are withdrawn (`syncFidelity: mirror`). The panel and Rovo never write to the graph; a sign-off, dismissal or undo made from the panel reaches the graph at the next background event or sweep, so **up to 1 hour later**. At most 200 findings are held; the sweep lists up to 400, because concurrent publishes can pass the cap. When the connection id changes, the objects written under the old id are deleted before local state is forgotten.
    - *Idempotency*: per issue + requirement version + code state, plus readers and connection (`graph-published:{issueId}.fingerprint`); unchanged means no write. `updateSequenceNumber` is the write time in ms and always grows.
    - *Connection*: nothing is written until an org admin connects ChangeGuard (Atlassian Administration → Apps → Connected apps → ChangeGuard → Connections); `onConnectionChange` (`graphConnectionChange`) stores the connection id, and on `DELETED` forgets every entry (Atlassian deletes the connection's data itself). The connector has no form, so it has no `validateConnection`.
    - *Failure*: every graph or Jira failure is logged and swallowed; publishing never fails a trigger. Switch: `GRAPH_PUBLISH` in `shared/config/defaults.ts`.
    - *Difference from `docs/source/`*: the source document only says "publish ChangeGuard findings into the graph"; the connector, access model and sweep above are the implementation of that line and add no scope.
  - *Fallback:* the graph returns no rows for ungranted scopes. Teams hide when unavailable and a failed cross-check is logged. Switch: `TEAMWORK_GRAPH` in `shared/config/defaults.ts`.

**Code hosts**

- *Bitbucket Cloud*: Forge events for pushes and pull requests give near-real-time code drift detection, and the Bitbucket API supplies file lists.
- *GitHub and GitLab*: commits, branches and PRs reach Jira through Jira's development integration. A scheduled trigger reads that information for tracked issues. File lists depend on what that data includes; where files are missing, every code event counts as material.

**Merge check (FR-45, T-1304)**

- *Two Forge apps.* The Bitbucket side is a separate Forge app in `companion/bitbucket/` (its own `app.id`, installed on the Bitbucket workspace). It never imports Jira app code and has two `bitbucket:mergeCheck` modules, `changeguard-issue-key` and `changeguard-qa`, both on `on-code-pushed` and `on-merge`, so the issue-key check can be made Required while the QA check stays Not required (a warning).
- *Issue-key check* (`companion/bitbucket/src/checks.ts`): keys of the `MERGE_CHECK_PROJECTS` projects in the source branch, the title or any PR commit message (read as the app, at most 100 commits). No key → fails with "Add a Jira issue key…"; an incomplete commit read says so.
- *QA check:* reads the PR head and its diffstat (at most 100 paths; more, or an unreadable list, is sent as unknown), then POSTs `{ issueKeys (1–10), headSha, files? }` to the Jira app's `merge-qa-check` web trigger URL (`MERGE_CHECK_URL`, only `https://<id>.hello.atlassian-dev.net/x1/…` or `…webtrigger.atlassian.app/public/…`, no query, redirects refused). Before any call it warns explicitly when it is not configured, the PR names no issue, names more than 10, or its commit messages could not all be read.
- *Authentication:* `Authorization: Bearer <MERGE_CHECK_TOKEN>`, an encrypted Forge variable set to the same value on both apps and separate from the repository webhook tokens. The Jira side compares it in constant time (SHA-256 of both, then `timingSafeEqual`, `adapters/code-hosts/signature.ts`); a token in the query string is never accepted. No token means every request is refused. Neither side logs the token.
- *Jira side* (`features/merge-check/webhook.ts` → `operations/check-merge-qa.ts`): 401 without the token, 405 for anything but POST, 503 when `MERGE_CHECK_PROJECTS` is empty or the lookup fails, 400 for an invalid body (≤ 64 KB, keys `^[A-Z][A-Z0-9_]{0,19}-[1-9]\d{0,14}$`, hex SHA, ≤ 100 paths of ≤ 512 chars), else 200 `{ "verdicts": { "PAY-1": "retest" | "no-retest" | "unknown" } }` with `Cache-Control: no-store`. Nothing else leaves Jira: no summaries, names, dates or approvals. Nothing is written or stored.
- *Verdict* (per key, as the app, so issue security is enforced here): `unknown` when the project is not allowlisted, the issue does not exist, has moved, has a Jira security level (the `security` field; read as `IssueData.restricted`, and a missing value counts as restricted), has no record or no QA sign-off, or any read fails. These all give the same answer, so the reply cannot reveal that a restricted issue exists. A failure is logged as `merge-qa-check: PAY-1 unavailable (403)` (key and status only). `retest` when any current QA sign-off is already stale, or the head is not in the approved code baseline (nor covered by a "not material" dismissal) and the files are not all minor; `no-retest` otherwise.
- *Companion reply handling:* only `retest`/`no-retest` per requested key are used; anything else, a non-200 reply or a network error becomes "Could not verify QA approval…" (a warning, never a pass).
- Setup and the live merge test: `companion/bitbucket/SETUP.md`.

**Marketplace (bonus: Best Marketplace published app)**

- A free listing submitted for review. The review ticket link is enough for the bonus.
- Needs: a Marketplace vendor account, listing copy and screenshots (the two-lane timeline makes the hero image), a privacy policy, a support contact, and the data-security answers. The app runs only on Forge and reads code as metadata only, so those answers are short.

---

## Security, permissions and platform constraints

The app asks for the smallest set of scopes that covers reading issues and development information, searching, reading code metadata, and writing tasks, comments and issue properties. It never shows a user data they cannot already see.

**Scopes (to confirm with `forge lint`)**

| Scope | Why |
| --- | --- |
| `read:jira-work` | Read issues, links, remote links, changelogs and development information; JQL echo search |
| `write:jira-work` | Create retest tasks, issue links, comments, issue properties |
| `read:jira-user` | Who can browse an issue, for each published finding's access list (`GET /rest/api/3/user/viewissue/search`, T-1502). Added to the manifest Dec 18 |
| `read:page:confluence` | Linked design pages: title and version number (`GET /wiki/api/v2/pages/{id}`, T-1201) |
| `search:confluence` | Design doc suggestions by CQL (`GET /wiki/rest/api/search`, T-1203) and the CQL echo search (T-0703, `ECHO_SEARCH_CONFLUENCE = true` since Dec 18) |
| Bitbucket repository and pull request read scopes | Code events and file lists (Bitbucket Cloud only) |
| `storage:app` | Store versions, code baselines, evidence and assessments |
| Rovo, MCP and workflow validator scopes | As those modules require |
| `read:graph:issue:jira` | Teamwork Graph: start of every work-item query (T-0408, T-1206) |
| `read:graph:commit:external`, `read:graph:pull-request:external` | Teamwork Graph cross-check: commits and PRs linked to the issue (T-0408) |
| `read:graph:deployment:external` | Teamwork Graph deployments for deployment drift, R17 (T-1206) |
| `read:graph:project:jira`, `read:graph:team:atlassian` | Teams linked to a project, for "notify the Checkout team" (T-1501) |
| `write:object:jira`, `read:object:jira`, `delete:object:jira` | Teamwork Graph connector (T-1502): write, read back and withdraw ChangeGuard findings; the scopes the [`graph:connector` module](https://developer.atlassian.com/platform/forge/manifest-reference/modules/teamwork-graph-connector/) requires |

The six `read:graph:*` scopes are read-only, used as the user only, and must be granted by an **org admin** at install (Connected apps → ChangeGuard → Permissions). Adding them is a scope change: `forge deploy` creates a major version and the site needs `forge install --upgrade` (the user approves) before the graph answers. Without them the graph silently returns no rows and those features hide.

The T-1502 connector adds `write:object:jira`, `read:object:jira`, `delete:object:jira` and `read:jira-user`, the `graph:connector` module and an hourly `scheduledTrigger`. That is again a scope change: `forge deploy` needs `--approve MAJOR_VERSION_RULE` (non-interactive) or the interactive approval, then `forge install --upgrade` on the site (the user approves), and an org admin must connect the connector before anything is published.

**Who the app acts as**

- *Background triggers and scheduled code sync*: act as the app, because no user is present. They store snapshots and compute assessments, but never show data to anyone. The Teamwork Graph connector (T-1502) publishes a finding from these paths only, readable only by the accounts Jira says can browse that issue (see Teamwork Graph). The one exception is the opt-in severity policy comment on High/Critical issues (T-0903), which mentions only the stale approvers and says what changed on that same issue.
- *Release gate validator*: runs during the transition as the app and reads only stored state for that issue, plus the target status name (one `read:jira-work` call) when it would block.
- *Project page*: searches, reads issues and checks project admin as the viewing user, so it lists only issues they can open; it reads records from storage and writes only a gate override (admins only) and, after the user confirms a link suggestion, a remote link on the issue as the user plus the issue's record (needs edit-issue or project-admin permission, checked as the user). The code connection health lists every repository that sent webhooks to this installation (names and counts only); link suggestions are shown only for issues the viewer can open. The web trigger URL is shown to project admins only, and the URL token never.
- *Issue panel, project page, Rovo actions, MCP tools*: read, search and write as the signed-in user. A user who cannot see PAY-110, a Confluence page or a repository will not see it in an impact set, echo list or code tab, and tasks they create are created in their name. *(Implemented for linked issues, T-0801: `operations/get-change-impact.ts` checks every issue key in the impact set and echoes with one bulk fetch as the user (`POST /rest/api/3/issue/bulkfetch`, `read:jira-work`) and drops the ones not returned; if the check fails it shows no linked issues. Confluence pages are not checked yet.)*
- *Project settings page*: reads and writes `config:{projectKey}` only for project admins. The resolver takes the project from the Forge context (never the payload) and `operations/update-project-settings.ts` checks `ADMINISTER_PROJECTS` as the user (`GET /rest/api/3/mypermissions`, `read:jira-work`, `adapters/jira/permissions.ts`) on every read and save; if the check fails it refuses.
- *Evidence, reasons and dismissals* record the acting user's Atlassian account id, so the audit trail cannot be faked through the UI.

**Loop and abuse protection**

- Triggers ignore events caused by the app itself.
- Writes to the issue property do not change tracked fields, so they never create a new version.
- Remediation actions are idempotent per version and code baseline: clicking "Create retest tasks" twice does not create duplicates.
- Echo search runs once per version, and code sync uses a cursor, so neither repeats work on every panel open.

**Forge platform constraints that shape the design**

- Functions have a run-time limit, so each trigger handles one issue or one code event and stays short. Echo search and code sync run as separate, cached steps, and the project page and validator read stored records instead of recomputing.
- Storage values have a size limit, which is why history, code events and echoes are capped.
- Forge LLM is not used, because Rovo covers the language tasks.
- "Runs on Atlassian": **given up on Dec 17** for Bitbucket commit file lists (one external host, `api.bitbucket.org`, read-only repository access token `BITBUCKET_TOKEN`; ADR-0002 amendment 2).

---


**Dec 18 implementation note:** Retest remediation excludes tests that only cover unchanged criteria, repairs incomplete links on retry and reports partial failures. Rovo previews the notification roles and sends the optional comment through the same notification operation after confirmation. Release readiness ignores stored overrides when overrides are disabled. This architecture note records implementation changes beyond the original historical PRD source.

Rovo and the issue panel now check stored Confluence page citations as the viewing user, redact restricted risk-rule citation details while retaining their score, and disclose that hidden items exist. Rovo release readiness reports incomplete results when rows are missing, search is truncated, or filtering limits coverage. Test drafts omit linked tests that cover only unchanged criteria.

**QA filter index (Dec 18 follow-up):** the Jira issue read requests the existing `changeguard` property. ChangeGuard compares derived fields with Jira’s actual property and repairs missing or old-format properties on open or reassessment. No new requirement version is created for a property repair. A previously tracked stale issue that has not yet been opened or updated since the upgrade must refresh before the new QA-specific index includes it. The filter uses its own indexed string field per the [Forge entity property reference](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-entity-property/). The original PRD source remains historical.

**Release gate follow-up (Dec 18):** an override records the distinct retained material code event SHAs in addition to its story version and stale sign-off ids. Material events that were unknown when it was given invalidate it; duplicate SHA events and minor-only changes preserve it. For older overrides without a snapshot, newly dated material events invalidate the override. As with the engine, detection is bounded by the retained code history. The administrator resolves the configured status to its project-specific ids on save via the [Jira statuses API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-projects/#api-rest-api-3-project-projectidorkey-statuses-get), leaving the original PRD source historical.

**Live QA follow-up (Dec 19).** The panel keeps the manual sign-off role picker available when recorded sign-offs are current, allowing further roles to approve. Repeating the same sign-off uses the existing idempotency check. The audit export starts with an empty release selection and asks the user to choose a fix version before building the CSV. These UI details extend the historical PRD source.
