# ChangeGuard AI — Folder structure and code architecture

How the code is organised, why, and where each new file goes. The reasoning and trade-offs are in [ADR-0001](adr/0001-lightweight-feature-core-architecture.md). The runtime design (Forge modules, data model, engine rules) is in [architecture.md](architecture.md).

## 1. The idea in one picture

**Lightweight architecture: feature folders on top of a pure core.**

```mermaid
flowchart TB
  subgraph F[features/ — one folder per feature: entry points + UI]
    T[tracking] --- P[issue-panel] --- G[glance] --- PP[project-page] --- R[remediation] --- RG[release-gate] --- AG[agents]
  end
  OPS[operations/ — the 8 shared operations]
  CORE[core/ — the brain: pure logic, no Forge, no network, no clock]
  AD[adapters/ — Jira · Confluence · Bitbucket · Teamwork Graph · storage]
  SH[shared/ — UI pieces, copy.ts, config]

  F --> OPS
  F --> SH
  F --> AD
  OPS --> CORE
  OPS --> AD
  AD --> CORE
```

| Layer | One-line job | Knows about Forge? |
| --- | --- | --- |
| `core/` | Decide: diff, classify, staleness, risk, impact | **No.** Plain data in, plain data out |
| `operations/` | Do one use case: load → decide → save | Only through adapters |
| `adapters/` | Talk to the outside world (REST, storage) | Yes |
| `features/` | Entry points (triggers, resolvers, validator, Rovo actions) and screens | Yes |
| `shared/` | UI building blocks, all user-facing text, config defaults | UI only |

## 2. The dependency rule

Imports may only point **down** this list:

```
features  →  operations  →  core
    ↘           ↓
      adapters  →  core (types only)
shared  ← features (UI only)
```

| From ↓ may import → | core | operations | adapters | features | shared |
| --- | --- | --- | --- | --- | --- |
| **core** | ✅ | ❌ | ❌ | ❌ | ❌ |
| **operations** | ✅ | ✅ | ✅ | ❌ | ✅ (config only) |
| **adapters** | ✅ (types) | ❌ | ✅ | ❌ | ✅ (config only) |
| **features** | ✅ (types) | ✅ | ✅ | ❌ (not another feature) | ✅ |
| **shared** | ✅ (types) | ❌ | ❌ | ❌ | ✅ |

The rule is enforced by ESLint (`import/no-restricted-paths`), so a broken import fails `npm run lint` and CI.

Two strict rules, everything else pragmatic:
1. **`core/` is pure.** No `@forge/*`, no `fetch`, no `Date.now()` or `new Date()` (time is a parameter), no randomness.
2. **All outside calls go through `adapters/`.** No feature or operation calls `requestJira` directly.

## 3. The full tree

```
ChangeGuardAI /
├── manifest.yml                     Forge app definition; sections grouped by feature
├── package.json  tsconfig.json  vitest.config.ts  eslint.config.js  .prettierrc
├── .gitignore  .nvmrc
│
├── src/
│   ├── index.ts                     Re-exports every handler that manifest.yml names. Nothing else.
│   │
│   ├── core/                        🧠 PURE domain logic
│   │   ├── types.ts                 IssueRecord, Version, AcItem, CodeEvent, CodeBaseline,
│   │   │                            Evidence, Assessment, ProjectConfig  ← the team contract
│   │   ├── requirement/             normalise.ts, ac-items.ts, snapshot.ts, coalesce.ts,
│   │   │                            diff.ts, classify.ts, numbers.ts, similarity.ts
│   │   ├── util/                    sha256.ts (pure, portable; no node:crypto in core)
│   │   ├── code/                    link-matcher.ts, paths.ts, code-drift.ts, baseline.ts
│   │   ├── evidence/                lifecycle.ts (valid → stale → superseded), status-map.ts
│   │   ├── risk/
│   │   │   ├── rules/               r01-qa-stale.ts … r17-deploy-drift.ts, index.ts (registry)
│   │   │   └── score.ts             sum × weights, caps, bands
│   │   ├── impact/                  impact-set.ts, echo-values.ts
│   │   ├── summary/                 property-summary.ts (the `changeguard` issue property)
│   │   ├── record.ts                emptyRecord, storage caps
│   │   ├── design/                  design-drift.ts                     (added in M5)
│   │   └── assess.ts                record + config + now → new record with assessment
│   │
│   ├── operations/                  🔁 Use cases: shared by panel, project page, Rovo, MCP, triggers
│   │   ├── context.ts               Deps passed in: { jira, confluence, code, store, now, asUser }
│   │   ├── record-requirement-change.ts   record-code-event.ts   record-evidence.ts
│   │   ├── get-change-impact.ts     list-stale-approvals.ts   get-requirement-history.ts
│   │   ├── get-code-activity.ts     get-retest-plan.ts        find-echoes.ts   scan-echoes.ts
│   │   ├── draft-test-updates.ts    create-remediation-tasks.ts
│   │   └── index.ts
│   │
│   ├── adapters/                    🔌 Outside world (each has a fake for tests)
│   │   ├── jira/                    client.ts (asUser/asApp), issues.ts, search.ts, links.ts,
│   │   │                            comments.ts, properties.ts, dev-info.ts, adf.ts
│   │   ├── confluence/              cql.ts, pages.ts
│   │   ├── code-hosts/              webhook-payloads.ts (Bitbucket + GitHub), signature.ts  (ADR-0002)
│   │   ├── teamwork-graph/          client.ts (reads, asUser), connector.ts (graph:connector writes, T-1502)  (M6)
│   │   ├── queue/                   echo-queue.ts (Forge async events, @forge/events)
│   │   └── storage/                 kv.ts (Forge KVS), memory.ts (tests), records.ts, config.ts,
│   │                                echo-scans.ts
│   │
│   ├── features/                    📦 One folder per feature
│   │   ├── tracking/                issue-trigger.ts, code-webhook.ts (ADR-0002), echo-worker.ts,
│   │   │                            graph-connector.ts (connector onConnectionChange + hourly sweep, T-1502)
│   │   ├── issue-panel/
│   │   │   ├── resolver.ts          backend for the panel
│   │   │   ├── view-model.ts        record → what the screen shows (pure, tested)
│   │   │   └── ui/                  Panel.tsx, Headline.tsx, Timeline.tsx, Nudge.tsx,
│   │   │                            tabs/WhatChanged.tsx, Code.tsx, Impact.tsx, Echoes.tsx, Risk.tsx, History.tsx
│   │   ├── glance/                  resolver.ts, ui/Glance.tsx
│   │   ├── project-page/            resolver.ts, ui/Readiness.tsx, StaleTable.tsx, export-csv.ts
│   │   ├── project-settings/        resolver.ts, form-model.ts, ui/index.tsx (jira:projectSettingsPage, admins only)
│   │   ├── remediation/             actions.ts (retest tasks, re-approve, dismiss, undo)
│   │   ├── release-gate/            validator.ts
│   │   ├── agents/                  rovo-actions.ts, prompt.txt          (MCP reuses the same actions)
│   │   ├── design-docs/                                                  (added in M5)
│   │   └── code-connection/                                              (added in M5)
│   │
│   └── shared/                      🧩 Used by two or more features
│       ├── ui/                      RiskBadge.tsx, StatusLozenge.tsx, EmptyState.tsx, Collapsible.tsx
│       ├── copy.ts                  ALL user-facing text (plain language, FR-48)
│       └── config/                  defaults.ts (minor paths, status names, rule points)
│
├── test/
│   ├── fixtures/                    pay-102.ts, pay-118.ts, typo-fix.ts, reword.ts, test-only-commit.ts
│   ├── golden/                      example-a.test.ts (= 94 Critical), example-b.test.ts (= 76 High)
│   └── fakes/                       in-memory adapters used by operation tests
│
├── scripts/                         seed-demo.ts
├── docs/                            prd, design, architecture, features, milestones, …
│   └── adr/                         one short file per architecture decision
├── .github/
│   ├── workflows/ci.yml             test · typecheck · lint · forge lint on every PR
│   ├── pull_request_template.md
│   └── CODEOWNERS
└── .claude/                         Claude Code workflow
```

Unit tests sit **next to** the file they test (`classify.ts` → `classify.test.ts`). `test/` holds only what is shared: fixtures, golden tests and fakes. Forge bundles only what `index.ts` imports, so test files never ship.

## 4. Grow it, don't pre-build it

Create folders when their milestone starts, not before. Empty folders confuse people.

| Milestone | Folders that exist |
| --- | --- |
| M0 | `core/types.ts`, `shared/config/`, `test/fixtures/`, tooling, CI |
| M1 | `core/requirement`, `core/code`, `core/evidence`, `core/risk`, `core/impact`, `core/assess.ts`, `test/golden` |
| M2 | `adapters/jira`, `adapters/code-hosts`, `adapters/storage`, `operations/record-*`, `features/tracking` |
| M3 | `features/issue-panel`, `features/glance`, `shared/ui`, `shared/copy.ts`, `operations/get-*` |
| M4 | `features/project-page`, `features/remediation`, `features/release-gate`, `adapters/confluence` |
| M5 | `core/design`, `features/design-docs`, `features/code-connection` |
| M6 | `features/agents`, `adapters/teamwork-graph` |

## 5. Where does my code go?

| I'm writing… | Put it in | Example |
| --- | --- | --- |
| A decision with no I/O | `core/<area>/` | "Is this number change material?" |
| A new risk rule | `core/risk/rules/rNN-name.ts` + register in `rules/index.ts` | `r18-…` |
| A call to Jira, Confluence, Bitbucket or storage | `adapters/<system>/` | "Create an issue link" |
| A use case that loads, decides and saves | `operations/` | "Get the retest plan for PAY-102" |
| A trigger, resolver, validator or Rovo action | `features/<feature>/` | `release-gate/validator.ts` |
| A screen or a component used by one feature | `features/<feature>/ui/` | `Timeline.tsx` |
| A component used by two or more features | `shared/ui/` | `RiskBadge.tsx` |
| Any text a user reads | `shared/copy.ts` | "QA sign-off is stale" |
| The Jira side of the Bitbucket merge check (web trigger) | `features/merge-check/` → `operations/check-merge-qa.ts` | `merge-check/webhook.ts` |
| Code for the Bitbucket merge checks themselves | `companion/bitbucket/src/` (a separate Forge app; imports nothing from `src/`) | `checks.ts` |

**When unsure:** put it in the feature folder. Move it to `shared/` or `core/` only once a second feature needs it.

## 6. How a request flows (example: PAY-102 is edited)

```
Jira "issue updated" event
  → features/tracking/issue-trigger.ts           (entry point, thin)
  → operations/record-requirement-change.ts      (use case)
      → adapters/jira/issues.ts      get the issue (asApp)
      → adapters/storage/records.ts  load the record
      → core/assess.ts               snapshot → coalesce → diff → classify → staleness → risk   (pure)
      → adapters/storage/records.ts  save
      → adapters/jira/properties.ts  write the JQL flag
  → panel, Rovo and MCP later read the same record through operations/get-change-impact.ts
```

## 7. Naming

| Thing | Convention | Example |
| --- | --- | --- |
| Files and folders | kebab-case | `code-drift.ts`, `issue-panel/` |
| React components | PascalCase file | `Timeline.tsx` |
| Risk rules | `rNN-short-name.ts` | `r13-code-after-qa.ts` |
| Operations | verb-noun | `get-retest-plan.ts` |
| Tests | same name + `.test.ts` | `classify.test.ts` |
| Handler exports in `index.ts` | camelCase, matching `manifest.yml` | `issueTrigger`, `panelResolver` |

## 8. Working as a team of two

**Ownership** (written into `.github/CODEOWNERS`):

| Person A: backend and brain | Person B: UI and product |
| --- | --- |
| `core/`, `operations/`, `adapters/`, `features/tracking`, `features/agents`, `features/release-gate` | `features/issue-panel`, `glance`, `project-page`, `remediation` (UI), `shared/ui`, `shared/copy.ts`, `scripts/seed-demo.ts` |

**Shared hot files: agree before changing.**
- `core/types.ts`: the contract between you. Lock it at the end of M0, and change it only together.
- `manifest.yml`: keep sections grouped by feature, and say so when you edit it.
- `test/fixtures/`: add to them freely, but don't change existing values without telling the other person.

**Day-to-day**
- One branch per task: `t-0302-classify-numbers`. Merge to `main` through a short PR, with CI green.
- Each developer gets their own Forge environment (`forge environments create`), so your deploys don't overwrite each other.
- One shared demo site for the walkthrough and the video.
- Person B can build screens before the backend exists by using `view-model.ts` with the fixtures.
