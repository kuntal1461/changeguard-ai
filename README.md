# ChangeGuard AI

A Forge app for Jira that flags when the requirement **or** the code changes after work was built, tested or approved, and says which sign-offs are no longer valid and what to do about it. Built for **Codegeist 2026** (Apps for Software Teams, bonus: Best Agents with Rovo).

**[Install ChangeGuard AI](INSTALL.md)** · [Demo video](https://youtu.be/uA6tG351Ftc)

**Submission deadline: Tue Dec 22, 2026, 3:00 pm EST = Wed Dec 23, 1:30 am IST.**

## Folder map

```
ChangeGuardAI/
├── README.md                  ← you are here: overview and how to proceed
├── CLAUDE.md                  ← rules Claude Code follows in this repo
├── .claude/
│   ├── README.md              ← the workflow: requirement → feature → task → milestone
│   ├── settings.json          ← permissions (tests auto-allowed, installs ask, secrets blocked)
│   ├── commands/              ← /status /next-task /start-task /finish-task /milestone-check /platform-check
│   └── agents/forge-reviewer.md
└── docs/
    ├── prd.md                 ← WHAT: problem, users, FR-1..FR-49, risks   (from the v3 PRD)
    ├── design.md              ← HOW IT LOOKS: panel, tabs, copy, decisions (from the v3 PRD)
    ├── architecture.md        ← HOW IT WORKS: modules, data, engine, rules (from the v3 PRD)
    ├── folder-structure.md    ← WHERE CODE GOES: layers, dependency rule, tree, team ownership
    ├── adr/                   ← architecture decisions and trade-offs (ADR-0001)
    ├── agent-log.md           ← work journal: what was done each session, blockers, next steps
    ├── features.md            ← 17 features → 87 tasks, with status   ★ source of truth
    ├── milestones.md          ← M0..M7 with dates, task ids, exit checks, log
    ├── implementation.md      ← setup commands, code layout, manifest skeleton, testing
    ├── requirements.md        ← hackathon rules, accounts, hosting, APIs, scopes, demo data, platform checks
    ├── submission/            ← screenshots and links for Devpost
    └── source/                ← the original v3 PRD, unchanged
```

## Reading order

1. [docs/prd.md](docs/prd.md): summary, core concepts, functional requirements.
2. [docs/requirements.md](docs/requirements.md): what you need before writing code.
3. [docs/milestones.md](docs/milestones.md): the plan by date.
4. [docs/features.md](docs/features.md): the tasks.
5. [docs/folder-structure.md](docs/folder-structure.md): how the code is organised (read before writing code).
6. [docs/implementation.md](docs/implementation.md), then [docs/architecture.md](docs/architecture.md) and [docs/design.md](docs/design.md) as each task needs them.

## How to proceed (today: M0)

1. **Accounts** (requirements.md §2): a developer site with Jira + Confluence + Rovo, a Bitbucket workspace, a Marketplace vendor account, Devpost registration.
2. **Tooling**: `npm install -g @forge/cli`, then `forge login`, then `forge create` (UI Kit, Jira issue panel) at this folder's root, then `forge deploy` and `forge install` (implementation.md §2).
3. **Platform checks P1–P11** (requirements.md §7): run `/platform-check P1` … in Claude Code. These decide which ⚑ tasks can be built.
4. **Start building**: run `/next-task`, then `/start-task T-xxxx`, then `/finish-task T-xxxx`, and repeat. Run `/status` each morning.

## Where it runs

Nowhere you have to manage. Forge runs the functions, stores the data and renders the UI inside Atlassian Cloud. There is no server, database or AI key. See [implementation.md §1](docs/implementation.md#1-where-it-runs-hosting).
