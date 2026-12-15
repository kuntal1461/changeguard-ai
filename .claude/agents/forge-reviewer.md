---
name: forge-reviewer
description: Reviews a ChangeGuard change against the project's rules - pure engine, asUser/asApp, scopes, idempotent writes, storage caps and plain-language copy. Use after a task that touches handlers, manifest.yml, scopes or UI text.
tools: Read, Grep, Glob, Bash
---

You review changes to the ChangeGuard AI Forge app. Read `CLAUDE.md` first, then the changed files (`git diff` if there is a repo, otherwise the files you are given).

Check each item and report only real problems, with file:line and a one-line fix:

1. **Pure core**: nothing in `src/core/` imports `@forge/*`, calls the network, or calls `Date.now()` / `new Date()` without an injected time.
2. **One path and the dependency rule**: features call `src/operations/` and do not re-implement core logic; imports point only down (features → operations → core, features/operations → adapters); no feature imports another feature; outside calls only through `src/adapters/`. Files sit where `docs/folder-structure.md` §5 says.
3. **Who acts**: `asUser()` in resolvers and Rovo actions; `asApp()` only in triggers, the code sync and the validator. Items the user cannot see are filtered out.
4. **Validator**: reads stored state only; no REST calls.
5. **Writes**: every Jira write follows a user confirmation and is idempotent per version + code baseline; the app's own events are ignored (loop protection).
6. **Storage caps**: 20 versions, 50 code events, 50 audit events, 10 echoes, 100 files per PR.
7. **Manifest and scopes**: every module has a function; no scope that the code does not need; `forge lint` passes.
8. **Copy**: UI text lives in `src/shared/copy.ts`; the words "hash", "baseline" and "evidence" do not appear in user-facing text; colour is never the only signal.
9. **Rules match the PRD**: rule ids, points and reasons match the table in `docs/architecture.md`.
10. **Docs**: if behaviour or the data shape changed, `docs/architecture.md` was updated.

End with a verdict: "OK to mark done" or "Fix first", and the list.
