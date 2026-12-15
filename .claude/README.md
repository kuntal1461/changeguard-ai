# How we work with Claude Code on ChangeGuard AI

## The chain: requirement → feature → task → milestone

```mermaid
flowchart LR
  FR[PRD requirement<br/>FR-12] --> F[Feature<br/>F04 Code drift]
  F --> T[Task<br/>T-0403 classify code events]
  T --> M[Milestone<br/>M1 Engine]
  M --> D[Exit check<br/>demo on dev site]
```

- **Requirement (FR-n)**: what the product must do, in [docs/prd.md](../docs/prd.md).
- **Feature (Fnn)**: a group of related FRs, in [docs/features.md](../docs/features.md).
- **Task (T-FFNN)**: one small, checkable piece of work with a *Done when* check. Its status lives only in features.md.
- **Milestone (M0–M7)**: a dated batch of tasks with an exit check, in [docs/milestones.md](../docs/milestones.md).

## Daily loop

```
/status                 → where are we, what is blocked
/next-task              → which task to do next and why
/start-task T-0302      → plan, tests first, implement, mark [~]
/finish-task T-0302     → run the Done-when check, tests, mark [x], suggest a commit
/milestone-check M1     → run a milestone's exit check
/platform-check P4      → research and record one M0 platform question
```

## Files in this folder

| File | Purpose |
| --- | --- |
| `settings.json` | Permissions: allows tests, lint and dev deploys without prompts; asks before installs and production; blocks reading secrets |
| `commands/status.md` | `/status` |
| `commands/next-task.md` | `/next-task` |
| `commands/start-task.md` | `/start-task T-xxxx` |
| `commands/finish-task.md` | `/finish-task T-xxxx` |
| `commands/milestone-check.md` | `/milestone-check Mx` |
| `commands/platform-check.md` | `/platform-check Px` |
| `../docs/agent-log.md` | Session journal; `/finish-task` adds an entry, and every session starts by reading the top entry |
| `agents/forge-reviewer.md` | A subagent that reviews a change against the PRD rules, layering, scopes and copy |

## Status markers in features.md

| Marker | Meaning |
| --- | --- |
| `[ ]` | Open |
| `[~]` | In progress |
| `[x]` | Done: its *Done when* check passed |
| `[-]` | Dropped: the reason and fallback are written after it, and in the milestone log |
