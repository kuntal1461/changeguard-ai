---
description: Pick the next task to work on and explain why
---

Choose the next task.

1. Find the actual milestone: the first one in `docs/milestones.md` whose tasks are not all `[x]` or `[-]`.
2. From that milestone's task list, in listed order, pick the first task in `docs/features.md` that is `[ ]` and whose *Needs* are all `[x]`. If a `[~]` task exists, suggest finishing it first.
3. Show:
   - The task line (id, milestone, text, *Done when*, *Needs*).
   - The FRs and rules it serves, quoted briefly from `docs/prd.md` / `docs/architecture.md`.
   - The files it will likely touch (from the layout in `docs/implementation.md`).
   - One or two runner-up tasks that could be done in parallel.
4. Change no files. End with: "Run `/start-task <id>` to begin."
