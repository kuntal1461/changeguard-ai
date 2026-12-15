---
description: Show the current milestone, task progress and blockers
---

Report the ChangeGuard project status.

1. Read `docs/milestones.md` (timeline, task lists and log) and `docs/features.md` (task lines only: lines starting with `- [`).
2. Today's date decides which milestone *should* be active; the first milestone whose exit check is not fully ticked is the *actual* one.
3. Output, briefly:
   - Today's date, the time left until the deadline (Dec 23, 2026, 1:30 am IST), the expected milestone and the actual one.
   - A table per milestone: done / in progress / open / dropped counts.
   - Tasks marked `[~]` (in progress).
   - Blockers: open ⚑ platform tasks in past milestones, and the latest log entries.
   - If the actual milestone is behind the expected one by more than half a day, say so plainly and list the open tasks needed for the demo video (M1–M4) first.
4. Change no files.
