---
description: Start a task - plan, write tests first, implement
argument-hint: T-xxxx
---

Start task $ARGUMENTS.

1. Find `$ARGUMENTS` in `docs/features.md`. If it does not exist, or its *Needs* are not done, stop and say so.
2. Read only the PRD/architecture/design sections that the task touches. Restate in 3–6 lines: the goal, the *Done when* check, the FRs and rules involved, and the files to create or change.
3. Mark the task `[~]` in `docs/features.md`.
4. Place every new file according to "Where does my code go?" in `docs/folder-structure.md`.
   If the task touches `src/core/`: write failing Vitest tests first (use `test/fixtures/`), run them to see them fail, then implement until they pass.
   Otherwise: implement, add adapter tests with a mocked `@forge/api` where it makes sense, and list the manual check on the dev site.
5. Follow the rules in `CLAUDE.md` (pure core, dependency rule, `src/operations/`, adapters for outside calls, asUser/asApp, copy in `shared/copy.ts`, storage caps, confirm before writes).
6. Run `npm test`, `npm run typecheck` and `npm run lint`. If manifest.yml changed, also run `forge lint`.
7. Report what was built, the test results, and anything left for `/finish-task`. Do not mark the task `[x]` here.
