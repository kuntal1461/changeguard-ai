# ADR-0001: Lightweight architecture — feature folders on top of a pure core

- **Status:** Accepted
- **Date:** 2026-12-16
- **Deciders:** ChangeGuard team (2 people)

## Context

- One Forge app with many entry points: issue trigger, code trigger, scheduled sync, issue panel, sidebar glance, project page, workflow validator, Rovo actions, MCP tools.
- The PRD requires that every entry point **gives the same answer**, and that the engine is **deterministic and auditable**.
- **Two developers** have **six days** (deadline Dec 22, 2026), so they must work in parallel without merge conflicts.
- Several platform capabilities are **unconfirmed** (Jira development information, Bitbucket events in the same app, Teamwork Graph, MCP). The code must survive a "no" from M0 without spreading changes everywhere.
- Forge expects **one app package** with one `manifest.yml`.

## Decision

Organise `src/` as five folders, with one dependency rule:

| Folder | Role |
| --- | --- |
| `core/` | Pure domain logic (diff, classify, staleness, risk, impact). No Forge, network or clock. |
| `operations/` | The use cases, including the 8 shared operations. Every surface calls these. |
| `adapters/` | All calls to Jira, Confluence, Bitbucket, Teamwork Graph and storage. Each has a fake for tests. |
| `features/` | One folder per feature, holding its entry points and its screens. |
| `shared/` | UI components, `copy.ts` and config used by two or more features. |

Imports point only down: features → operations → core, and features/operations → adapters. `core/` imports nothing. ESLint enforces this.

Only two rules are strict: **core is pure**, and **outside calls go through adapters**. Everything else is pragmatic. Folders are created when their milestone starts. Details are in [folder-structure.md](../folder-structure.md).

## Why

| Driver | How the decision answers it |
| --- | --- |
| Same answer everywhere | One `core/` plus one `operations/` layer; no surface has its own logic |
| Deterministic and auditable | Pure `core/` → full unit and golden tests (example A = 94, B = 76) |
| Two people in parallel | Separate feature folders and clear `CODEOWNERS` → few conflicts |
| Platform unknowns | A "no" in M0 means swapping one adapter (for example dev-info → Bitbucket API), not rewriting features |
| Many tunable risk rules | One file per rule, plus a registry |

## Options considered

| Option | Verdict | Reason |
| --- | --- | --- |
| A. Layered by type (`engine/ jira/ handlers/ frontend/`), the earlier draft | Rejected | Simple, but every feature touches 4–5 shared folders → constant conflicts for 2 people; no clear ownership |
| B. **Feature folders + pure core + adapters (light hybrid)** | **Chosen** | Parallel work, one source of truth, platform risk isolated, low ceremony |
| C. Feature folders only, no shared core | Rejected | Logic would be copied per feature; the panel, gate and Rovo would drift apart |
| D. Full DDD / hexagonal, with interfaces everywhere | Rejected | Too much ceremony for 6 days; we keep only its useful parts (pure core, adapters) |
| E. Monorepo (`packages/core`, `packages/app`, npm workspaces) | Rejected | Forge expects one app package; complicates bundling and deploys; overkill now |

## Consequences

**Positive**
- Each person mostly works in their own folders.
- The brain is fully testable without Jira, and tests run in seconds.
- A new feature means a new folder; a new rule means a new file.
- Platform answers from M0 change adapters, not features.

**Negative, and how we handle them**

| Cost | Mitigation |
| --- | --- |
| More folders and one extra hop when tracing code | Thin layers with one job each; a flow example in folder-structure.md §6 |
| Fuzzy boundaries ("is this core or a feature?") | The "where does my code go?" table; when unsure, keep it in the feature |
| `shared/` can become a dumping ground | Move code there only once a second feature uses it |
| `manifest.yml` and `core/types.ts` stay shared hot files | Lock `types.ts` at the end of M0; group manifest sections by feature; announce edits |
| About half a day of setup (ESLint boundaries, CI, fakes) | Done once in M0; it pays off from M1 |

## When to revisit

- The team grows past ~5 people or the app is maintained long-term → consider a monorepo with separate packages.
- A second Forge app is needed (for example a companion Bitbucket app, if P1 says no) → move `core/` to a shared package at that point.
