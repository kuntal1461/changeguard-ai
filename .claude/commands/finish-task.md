---
description: Verify a task's Done-when check, mark it done, and propose a commit
argument-hint: T-xxxx
---

Finish task $ARGUMENTS.

1. Read its line in `docs/features.md` and its *Done when* check.
2. Run `npm test`, `npm run typecheck` and `npm run lint` (and `forge lint` if the manifest changed). Report the real results.
3. Check the *Done when* condition:
   - If it can be checked automatically (tests, lint, a script), check it.
   - If it needs the dev site (for example "editing an issue creates a version"), give the user the exact manual steps and ask them to confirm the result. Do not assume it passed.
4. Use the `forge-reviewer` agent on the changed files when the task touched handlers, the manifest, scopes or UI copy.
5. Only when the check passed: mark the task `[x]` in `docs/features.md`. If behaviour or the data shape changed, update `docs/architecture.md`.
6. If the task closes its milestone's last open task, say so and suggest `/milestone-check`.
7. Add an entry at the top of `docs/agent-log.md` (date, who, task, done, decisions, blocked/open, next).
8. Propose (do not run) a commit: `git add …` and the message `$ARGUMENTS: <short summary>`.
