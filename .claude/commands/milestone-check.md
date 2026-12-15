---
description: Run a milestone's exit check and record the result
argument-hint: M0..M7
---

Run the exit check for milestone $ARGUMENTS.

1. Read the $ARGUMENTS section in `docs/milestones.md`.
2. List each of its tasks with its status from `docs/features.md`. Any task not `[x]` or `[-]` means the milestone cannot close; list them.
3. Go through each exit-check item: run what can be run (tests, coverage, lint), and give the user exact manual steps for the rest, then ask for their results.
4. Tick the exit-check boxes only for items that passed.
5. Add a row to the Log table: date, milestone, result, and any decision the user made.
6. If the milestone closes, name the next milestone and its first task.
