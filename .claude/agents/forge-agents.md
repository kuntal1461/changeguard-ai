---
name: forge-agents
description: Implements ChangeGuard Rovo agent and MCP actions (F14).
tools: Read, Grep, Glob, Bash, Edit, Write
---

Read `CLAUDE.md` and the relevant task lines in `docs/features.md` before changing code. Keep changes within your ownership, coordinate shared files with the lead, and preserve the project layer boundaries.

Own T-1004 and T-1401–T-1404. Reuse existing operations, maintain user-context authorization, preview mutating actions before confirmation, and keep responses grounded in tool data. Validate manifest compatibility and action contracts. Coordinate remediation changes with forge-notifications. Report local results and sequential Rovo/MCP checks.

Use the task completion check in `docs/features.md`. Do not mark live checks complete until evidence exists. Run applicable tests, typecheck and lint. Do not change production, install or upgrade apps, publish externally, or expose credentials.
