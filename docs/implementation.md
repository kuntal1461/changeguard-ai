# ChangeGuard AI — Implementation guide

How to build what [architecture.md](architecture.md) describes. Read it with [features.md](features.md), which says *what* to build next, and [requirements.md](requirements.md), which lists the accounts, APIs and data you need.

## 1. Where it runs (hosting)

You host nothing yourself. A Forge app runs entirely on Atlassian's cloud:

| Piece | Where it runs |
| --- | --- |
| Backend functions (triggers, resolvers, validator, Rovo actions) | Forge serverless runtime (Node.js), managed by Atlassian |
| UI (issue panel, sidebar glance, project page) | Inside Jira, rendered by UI Kit (`@forge/react`) |
| Data | Forge storage (key-value store) inside the customer's site, plus one Jira issue property |
| AI | Rovo (Atlassian's agent), so you need no AI key or LLM bill |
| MCP endpoint | Atlassian's MCP gateway: `https://mcp.atlassian.com/forge/<appId>` |

Forge has three environments: **development** (your daily work, `forge deploy`), **staging**, and **production** (what judges install). There is no server, database, Docker or domain to set up.

## 2. One-time setup

```bash
# Node 22 LTS or newer (you have 24.x, which is fine)
npm install -g @forge/cli
forge login                      # uses an Atlassian API token: id.atlassian.com → Security → API tokens

# Create the app at the repo root (choose: UI Kit → Jira → jira-issue-panel)
cd "/Users/kuntalmaity/Desktop/ChangeGuardAI "   # note the trailing space; keep the quotes
forge create                     # name it "changeguard"; move the generated files to the root if it makes a subfolder

npm install
npm install @forge/api @forge/kvs @forge/resolver @forge/react @forge/bridge @forge/events
npm install -D typescript vitest @vitest/coverage-v8 eslint @types/node tsx

forge deploy                     # to the development environment
forge install                    # choose Jira, enter your dev site URL; add --product confluence later for CQL
```

Daily loop:

```bash
forge tunnel          # runs functions on your machine against the real site; you see changes without redeploying
forge logs -e development --since 15m
forge lint            # checks the manifest and missing scopes
forge deploy && forge install --upgrade   # after you change scopes or modules
```

## 3. Repository layout

We use the **lightweight architecture**: feature folders on top of a pure core. The full tree, the "where does my code go?" table, naming and team ownership are in **[folder-structure.md](folder-structure.md)**; the reasoning is in [ADR-0001](adr/0001-lightweight-feature-core-architecture.md). In short:

```text
ChangeGuardAI /
  manifest.yml
  src/
    index.ts        handler exports named in manifest.yml
    core/           🧠 pure change engine (types.ts = the team contract)
    operations/     🔁 use cases shared by panel, project page, Rovo, MCP, triggers
    adapters/       🔌 Jira, Confluence, Bitbucket, Teamwork Graph, storage (+ fakes)
    features/       📦 one folder per feature: entry points + ui/
    shared/         🧩 ui/, copy.ts, config/
  test/             fixtures/, golden/, fakes/   (unit tests sit next to their files)
  scripts/          seed-demo.ts
```

Create folders when their milestone starts (see folder-structure.md §4).

## 4. Layering rules

```mermaid
flowchart LR
  F[features/] --> OPS[operations/]
  F --> SH[shared/]
  OPS --> CORE[core/: pure]
  OPS --> AD[adapters/]
  AD --> CORE
```

1. **`core/` is pure.** No `@forge/*`, no network, no `Date.now()` (time is a parameter). This keeps the PRD's promise that the engine is deterministic and unit-tested, and it makes the golden tests possible.
2. **Every surface goes through `operations/`.** The panel, project page, Rovo actions and MCP tools call the same eight operations, so they always agree.
3. **All outside calls go through `adapters/`.** Adapters also choose who the app acts as: `asUser()` for resolvers and Rovo actions, `asApp()` only for triggers, the code sync and the validator.
4. **A feature never imports another feature.** Shared things move to `shared/` (UI, text, config) or `operations/` (logic).
5. **The validator reads only stored state.** It does no recomputation and makes no network calls.
6. **All UI text lives in `shared/copy.ts`**, so the plain-language rule (FR-48) can be reviewed in one file.
7. ESLint (`import/no-restricted-paths`) enforces rules 1, 3 and 4; CI fails on a violation.

## 5. Manifest skeleton

A starting point only. Module and field names marked `# confirm` must be checked with `forge lint` and the [manifest reference](https://developer.atlassian.com/platform/forge/manifest-reference/) during M0.

```yaml
app:
  id: ari:cloud:ecosystem::app/<generated>
  runtime:
    name: nodejs22.x

modules:
  trigger:
    - key: issue-trigger
      function: issueTrigger
      events: [avi:jira:created:issue, avi:jira:updated:issue]
      filter:
        ignoreSelf: true                       # loop protection
  # Code activity arrives through repository webhooks (ADR-0002), not Bitbucket events or a dev-info sync.
  webtrigger:
    - key: code-webhook
      function: codeWebhook
      response:
        type: static      # required for Runs on Atlassian; return an outputKey (ADR-0002). Confirm schema with forge lint.
        outputs:
          - key: accepted
            statusCode: 202
            contentType: application/json
            body: '{"ok":true}'
          - key: rejected
            statusCode: 401
            contentType: application/json
            body: '{"ok":false}'
  consumer:
    - key: echo-consumer
      queue: echo-queue
      resolver: { function: echoWorker, method: run }

  jira:issuePanel:
    - key: changeguard-panel
      resource: panel
      render: native
      resolver: { function: panelResolver }
      title: ChangeGuard
      icon: resource:assets;icon.svg
  jira:issueContext:
    - key: changeguard-glance
      resource: glance
      render: native
      resolver: { function: glanceResolver }
      title: ChangeGuard
      label: ChangeGuard
  jira:projectSettingsPage:
    - key: changeguard-settings
      resource: settings
      render: native
      resolver: { function: settingsResolver }
      title: ChangeGuard
  jira:projectPage:
    - key: changeguard-project
      resource: project
      render: native
      resolver: { function: projectResolver }
      title: ChangeGuard
  jira:workflowValidator:                       # confirm: can it call a function (T-0107)
    - key: release-gate
      name: ChangeGuard release gate
      description: Blocks the transition while High or Critical approvals are stale
      function: validator
  jira:entityProperty:
    - key: changeguard-index
      entityType: issue
      propertyKey: changeguard
      values:
        - { path: stale, type: string, searchAlias: changeguardStale }
        - { path: drift, type: string, searchAlias: changeguardDrift }   # an array; each element is indexed
        - { path: risk, type: number, searchAlias: changeguardRisk }
        - { path: band, type: string, searchAlias: changeguardBand }

  rovo:agent:
    - key: changeguard-agent
      name: ChangeGuard
      description: Tells you which approvals went stale after the requirement or code changed
      prompt: resource:agent-prompt;prompt.txt
      conversationStarters:
        - Which approved stories in PAY changed after sign-off?
        - Is release 2.4 ready? What is still stale?
      actions: [get-change-impact, list-stale-approvals, get-requirement-history, get-code-activity,
                get-retest-plan, find-echoes, draft-test-updates, create-remediation-tasks]
  action:
    - key: get-change-impact
      name: Get change impact
      function: rovoActions
      actionVerb: GET
      description: Stale approvals, what changed, code activity, impact and risk for one Jira issue
      inputs:
        issueKey: { title: Issue key, type: string, required: true, description: "e.g. PAY-102" }
    # … one entry per operation; create-remediation-tasks uses actionVerb: CREATE
  rovo:mcp:                                    # confirm schema (T-1404)
    - key: changeguard-mcp
      name: ChangeGuard
      tools: [get-change-impact, list-stale-approvals, get-requirement-history, get-code-activity,
              get-retest-plan, find-echoes, draft-test-updates, create-remediation-tasks]

  # Every handler is re-exported from src/index.ts; the comment shows the feature folder it lives in.
  function:
    - { key: issueTrigger, handler: index.issueTrigger }       # features/tracking
    - { key: codeWebhook, handler: index.codeWebhook }         # features/tracking (ADR-0002)
    - { key: echoWorker, handler: index.echoWorker }           # features/tracking
    - { key: panelResolver, handler: index.panelResolver }     # features/issue-panel
    - { key: glanceResolver, handler: index.glanceResolver }   # features/glance
    - { key: projectResolver, handler: index.projectResolver } # features/project-page
    - { key: validator, handler: index.validator }             # features/release-gate
    - { key: rovoActions, handler: index.rovoActions }         # features/agents

resources:
  - { key: panel, path: src/features/issue-panel/ui/index.tsx }
  - { key: glance, path: src/features/glance/ui/index.tsx }
  - { key: project, path: src/features/project-page/ui/index.tsx }
  - { key: agent-prompt, path: src/features/agents/prompt }
  - { key: assets, path: assets }

permissions:
  scopes:
    - read:jira-work
    - write:jira-work
    - read:jira-user
    - storage:app
    - read:confluence-content.summary          # confirm current granular scope name
    # Bitbucket, Rovo, MCP, TWG scopes: add what forge lint asks for
```

## 6. Key flows in code

**Issue update (requirement side)**

```ts
// src/features/tracking/issue-trigger.ts — thin entry point
export async function issueTrigger(event) {
  await recordRequirementChange(appContext(), {
    issueId: event.issue.id, actor: event.atlassianId,
    at: new Date(event.timestamp), changelog: event.changelog,
  });
}

// src/operations/record-requirement-change.ts — the use case
export async function recordRequirementChange(ctx, input) {
  const issue  = await ctx.jira.getIssue(input.issueId);                   // adapter (asApp)
  const config = await ctx.store.config(issue.projectKey);                 // adapter
  const record = await ctx.store.record(issue.projectKey, issue.id) ?? emptyRecord(issue);
  const next   = assess(record, { issue, changelog: input.changelog,       // core: snapshot, coalesce,
                                  actor: input.actor, now: input.at }, config); // evidence, diff, risk (pure)
  await ctx.store.save(next);
  await ctx.jira.writeProperty(issue.id, summarise(next));                 // FR-22
  if (needsEchoSearch(record, next)) await ctx.queue.echo(issue.id, latestVersion(next));
  if (shouldComment(record, next)) await ctx.jira.notifyApprovers(next);   // FR-21, idempotent
}
```

**Code event** ([ADR-0002](adr/0002-code-changes-via-webhooks.md)): Bitbucket/GitHub webhook → `features/tracking/code-webhook.ts` (verify signature) → `operations/record-code-event.ts` → `adapters/code-hosts/webhook-payloads.ts` (parse) → `core/code/code-drift.ts` + `core/assess.ts` → `adapters/storage` → property.

**Panel open**: `features/issue-panel/resolver.ts` → `operations/get-change-impact.ts` (asUser context; recompute if behind; filter what the user cannot see) → `features/issue-panel/view-model.ts` → UI.

## 7. Testing

| Level | Tool | What |
| --- | --- | --- |
| Unit (most tests) | Vitest | Every `core/` module, table-driven, with fixtures; tests sit next to the file (`classify.test.ts`) |
| Golden | Vitest, `test/golden/` | Worked examples A = 94 Critical and B = 76 High, end to end through `core/assess.ts` |
| Operation | Vitest + `test/fakes/` (in-memory adapters) | Each operation's load → decide → save, idempotency |
| Adapter | Vitest + mocked `@forge/api` | Request shapes for Jira, Confluence and Bitbucket; storage caps |
| View model | Vitest + fixtures | `features/*/view-model.ts`: what each screen shows, before any UI exists |
| End to end | Manual script on the dev site | The demo script steps, after each milestone |
| Usability | 5 people, PRD task script | T-1703 |

Rules: `core/` is written test-first; coverage of `src/core` stays at 90% or more; never call `Date.now()` in the engine (inject the time).

## 8. Conventions

- TypeScript `strict`; no `any` in `core/` or `operations/`.
- Naming, file placement and team ownership: see [folder-structure.md](folder-structure.md) §5, §7 and §8.
- Ids: versions `v1..vn`, evidence `e1..en`, AC items `AC-1..AC-n`, rules `R1..R17`.
- Commit messages: `T-0302: classify number-set changes as material`.
- One task per branch when working with someone else: `t-0302-classify-numbers`.
- When a task changes the behaviour or the data shape, update [architecture.md](architecture.md) in the same commit.

## UI decision

**Decision (T-0108, Dec 16): UI Kit.** The spike (`features/issue-panel/ui/Timeline.tsx` + `timeline-model.ts`) drew two lanes with sign-off markers and a red stale run on the live panel using only UI Kit primitives, so Custom UI is not needed. The sample preview was taken off the panel on Dec 16, so test data is never mistaken for real results; the component stays for T-0803, which feeds it real records.

| Option | For | Against |
| --- | --- | --- |
| UI Kit (`@forge/react`) | Native look, design tokens, dark mode and accessibility for free; faster review | Limited layout primitives for a custom timeline |
| Custom UI (React + own HTML/CSS) | Full control of the two-lane timeline (SVG) | More work on theming, accessibility and bundle size |

Suggested default: UI Kit for everything, with the timeline built from `Box`/`Inline`/`Lozenge`/`xcss`. Switch only the panel to Custom UI if the spike fails.
