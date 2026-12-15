# ChangeGuard AI — project instructions for Claude Code

ChangeGuard AI is a Forge app for Jira (Codegeist 2026). It flags approvals that went stale because the requirement or the linked code changed after sign-off. Deadline: **Dec 22, 2026, 3:00 pm EST (Dec 23, 1:30 am IST)**.

**Project root:** `"/Users/kuntalmaity/Desktop/ChangeGuardAI "` (the folder name ends with a space). Always quote it in shell commands, and never create a `ChangeGuardAI` folder without the space.

## Read first

| File | Use it for |
| --- | --- |
| `docs/prd.md` | What the product must do (FR-1 to FR-49) |
| `docs/architecture.md` | Modules, data model, engine rules R1–R17, integrations, security |
| `docs/folder-structure.md` | **Where code goes**: layers, dependency rule, full tree, naming, team ownership |
| `docs/adr/` | Architecture decisions and their trade-offs (ADR-0001: lightweight architecture) |
| `docs/design.md` | Panel, tabs, copy, design decisions |
| `docs/features.md` | **Task list and status: the single source of truth** |
| `docs/milestones.md` | Which tasks belong to which milestone, exit checks, log |
| `docs/implementation.md` | Setup, layout, layering rules, manifest skeleton, testing |
| `docs/requirements.md` | Hackathon rules, accounts, APIs, scopes, demo data, platform checks |
| `docs/agent-log.md` | **Read the top entry first**: what happened last session, blockers, next steps |
| `.claude/README.md` | How the task workflow and slash commands work |

Do not load all of these at once. Read the section the current task needs.

## Workflow

1. Work one task (`T-FFNN`) at a time, from the current milestone, in the order listed in `docs/milestones.md`.
2. Before coding, restate the task's *Done when* check and its FRs/rules from the PRD.
3. Engine code is written test-first.
4. A task is done only when its *Done when* check passes. Then change `[ ]`/`[~]` to `[x]` in `docs/features.md`.
5. If a task cannot be done because of the platform, mark it `[-] (reason)` and apply the fallback from the PRD's risks table. Never drop or shrink scope silently; write it in the log in `docs/milestones.md`.

## Code rules

Architecture: **feature folders on top of a pure core** (`src/core/`, `src/operations/`, `src/adapters/`, `src/features/`, `src/shared/`). Before creating a file, check "Where does my code go?" in `docs/folder-structure.md`.

- `src/core/` is pure: no `@forge/*` imports, no network, no `Date.now()`. Time comes in as a parameter.
- Imports point only down: features → operations → core; features/operations → adapters. A feature never imports another feature.
- Every surface (panel, project page, Rovo, MCP, triggers) calls `src/operations/`; never duplicate core logic in a feature.
- All calls to Jira, Confluence, Bitbucket, Teamwork Graph and storage go through `src/adapters/`.
- `asUser()` in resolvers and Rovo actions; `asApp()` only in triggers, the code sync and the validator.
- The validator reads stored state only.
- All UI text goes in `src/shared/copy.ts`. The UI never says "hash", "baseline" or "evidence".
- Unit tests sit next to their file (`classify.test.ts`); shared fixtures, golden tests and fakes live in `test/`.
- `src/core/types.ts` is the team contract: change it only after both team members agree.
- Create folders when their milestone starts; don't pre-build empty ones.
- Respect the storage caps (20 versions, 50 code events, 50 audit events, 10 echoes, 100 files per PR).
- Writes to Jira happen only after the user confirms, and must be idempotent per version + code baseline.
- When behaviour or the data shape changes, update `docs/architecture.md` in the same change. If `docs/prd.md`, `docs/design.md` or `docs/architecture.md` change, mirror the change into `docs/source/` or note the difference.

## Commands

- `npm test` · `npm run typecheck` · `npm run lint`
- `forge lint` · `forge deploy` · `forge tunnel` · `forge logs -e development --since 15m`
- `forge install --upgrade` after a scope or module change (ask the user first: it changes the live site)

## Never

- Never commit API tokens, `.env` or Forge credentials.
- Never deploy to the **production** environment or create the distribution link without the user asking.
- Never post to the Marketplace, Devpost or YouTube on the user's behalf.
