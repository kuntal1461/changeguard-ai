# Agent log

A running work journal: what was done in each session (by Claude or a teammate), decisions, blockers and what's next. **Newest entry first.** Read the top entry when you start a session.

- Architecture decisions go in [adr/](adr/), not here. This log only links to them.
- Task status lives in [features.md](features.md); this log explains the *why* and the *what's next*.
- `/finish-task` adds an entry here.

Entry format:

```
## YYYY-MM-DD — <who> — <tasks>
**Done:** …
**Decisions:** …
**Blocked / open:** …
**Next:** …
```

---




## 2026-12-18 — Forge demo site for Rovo and the fresh-site test

- Free developer sites have no Rovo (Atlassian lists it for Standard/Premium/Enterprise; Codegeist forum threads confirm). Provisioned the free Forge demo site `one-atlas-o8r4w.atlassian.net` (enterprise Jira, Confluence and Rovo; expires 2027-03-18) with the user's approval.
- Installed the development app there: Jira in 49 s (`forge install --demo-site`), then Confluence. Used for Rovo checks (T-1004, T-1401 to T-1404) and the fresh-site test (T-1604).

## 2026-12-18 — Development deployment 6.0.0

- Authenticated Forge lint: zero errors, the `app.rovo` metadata warning and an egress web-trigger major-version approval. CLI 16.2.0's manifest validator is still the latest published schema (13.11.0) and rejects the documented `app.rovo` field.
- The first deploy found a UI bundle import of the backend status adapter. Moved the pure status comparison to `core/evidence/status-map.ts`. All 941 tests, TypeScript and ESLint passed after the fix.
- Forge deployment to development succeeded as version **6.0.0** with the major-version change approved. User approved the development installation upgrade. Forge upgraded Jira and the required Confluence installation on the same site; both commands reported success. The user's staged live checks, production and submission remain pending.

## 2026-12-18 — T-1103/T-1104 gate state and new material code

- Gate overrides now bind the retained material commits along with version and stale approval IDs. A late or new material commit invalidates the override; duplicates and minor events retain it. Legacy overrides fall back to timestamp comparison.
- Settings validates the enabled target against the project's real workflow statuses and persists their IDs. New gate decisions use storage alone; existing name-only settings continue to use the legacy lookup until saved again.
- Local `npm run check`: 941 tests, TypeScript and ESLint passed. Live testing remains pending.

## 2026-12-18 — T-0904 QA-specific Jira filter

- The old code-after-QA JQL matched code drift on any role. A dedicated `changeguardQaCodeStale` alias now matches stale QA approval with material code drift; it handles combined requirement/code drift. Existing issue properties are repaired on open or reassessment. A confirmed save upgrades the exact legacy built-in query in place and preserves customized filters.
- Local `npm run check`: 936 tests, TypeScript and ESLint passed. Development deployment and live JQL/board filter verification remain pending. Open older tracked issues once after upgrade to populate the new index.

## 2026-12-18 — Five independent Forge workstreams

- Notification and remediation: project-admin automatic notification toggle, affected-test selection, both story and test links, retry of missing links, truthful partial-failure reporting.
- Bitbucket: optional companion merge checks and separate authenticated, allowlisted Jira verdict endpoint. Local tests and schema validated; separate registration and development install pending.
- Teamwork Graph: corrected deployment query, exact membership when available, clear inference wording, limited graph-derived metadata, resilient team lookup. Publishing findings requires permission and deletion synchronization; no connector deployed.
- Rovo/MCP: confirmed optional notification and trusted principal context; readiness completeness, affected draft criteria, restricted page and risk citations, and missing historic text handled. CLI 16.2.0 was validated locally using a temporary compatible Node runtime. Its manifest schema rejects `app.rovo`; the metadata stays commented until a compatible schema is available.
- Release QA: ignore previous overrides when overrides disabled, competitive research added to PRD and source, updated submission and security drafts.
- Integrated local verification: `npm run check` passed (932 tests across 123 files, TypeScript and ESLint); main and companion schema checks passed (the latter with a temporary placeholder registration ID). Authenticated `forge lint` was blocked by missing Forge login.
- Live testing is sequential: first disposable PAY Story, QA sign-off, edit the number, measure the stale update and collect the actual issue key and screenshot. Do not close live checks without the user's result.

## 2026-12-17 (late) — Claude (lead) + build agents — M4/M5/M6/M7 in parallel
**Done:**
- Parallel agents built, and the lead merged, checked (771 tests, forge lint clean apart from the `app.rovo` warning) and deployed to development (4.5.0):
  - Remediation and actions: T-1001 to T-1003, T-0603, T-0903, T-0904.
  - Rovo agent and actions: T-1401 to T-1404.
  - Echoes and R15: T-0702 to T-0704 (Confluence search off).
  - Panel polish: T-0806, T-0807, T-0506, T-1004.
  - Code connection and release pack: T-1301 to T-1303, T-1204, T-1205.
  - Submission drafts in docs/submission/ (T-1702, T-1704 to T-1706).
- Commit file lists come from the Bitbucket diffstat API with `BITBUCKET_TOKEN` (ADR-0002 amendment 2). The app is no longer eligible for Runs on Atlassian.
**Decisions:** design-doc branch (T-1201 to T-1203) held unmerged: it needs `read:page:confluence` and `search:confluence`, a Confluence install and `forge install --upgrade`, which wait for the user's yes.
**Blocked / open:** `BITBUCKET_TOKEN` must be set again (it held the wrong text); the seed `--check` gets 401 from Jira and Confluence (needs a classic API token); Rovo is not on the site.
**Next:** live checks of the `[~]` tasks; T-1602 "Simulate a push"; Teamwork Graph (T-0408, T-1501, T-1502).

## 2026-12-17 — Claude (lead) + build/review agents — M2 webhook, M3 panel, T-1103, T-1603
**Done:**
- Bitbucket signatures never verified behind the Forge web trigger, so the webhook also accepts a separate URL token (ADR-0002 amended).
- A review agent's findings on the history logic are fixed.
- Build agents delivered, and the lead merged, checked (519 tests) and deployed to development:
  - T-0801 and T-0802: panel data and headlines.
  - T-0503, T-0804 and T-0805: sign-off button, tabs and nudges.
  - T-0902: glance.
  - T-1103: settings.
  - T-1603: seed script.
- No scope changes, so no reinstall was needed.

**Blocked / open (user):**
- Set `WEBHOOK_URL_TOKEN` and the Bitbucket URL.
- Fix the Atlassian API token (Confluence 401 in `seed --check`).
- Create a Bitbucket repository access token for the seed.
- Look at the panel, glance and settings live.
- Set `src/payment/**` as a high-risk path in PAY settings before seeding.

## 2026-12-16 — Claude — M2 live checks (T-0207, T-0502, T-0901, T-1601, T-0108)
**Done:** the PAY-2 retest passed. QA's sign-off was flagged on v1 after the limit changed to ₹50,000 (Risk 55, Medium: R1 +25, R4 +20, R7 +10), and `changeguardStale = "true"` returned PAY-2. The logs confirm the UPI edit was a quick save merged into v1 before QA approved, so binding the sign-off to v1 is correct. The panel line said "first seen" with the merged save's time; it now says "last changed …" once saves are merged or the story is past v1. The sample timeline is removed from the panel. T-0108 is closed with UI Kit, recorded in implementation.md. Deployed 3.4.0.
**Blocked / open:** T-0206's "within 10 s" check isn't measured yet. Steps 3–4 (webhook secret, Bitbucket webhook, test commit) are next for T-0405/T-0504. The T-1603 seed script comes after.

## 2026-12-16 — Claude — M2 bug fix (T-0502, T-0901)
**Done:** fixed the live PAY-1 failure (QA sign-off not marked stale). Edits and sign-offs are now read from the Jira changelog in order, so a late trigger can no longer fold an after-approval edit into the approved version. A status change ends the quick-save merge window, and saves with an unknown editor are never merged. Added `getChangelog` to the Jira adapter, `lastHistoryId` to the record (types.ts, optional field: the teammate needs to review it), and regression tests for late and on-time triggers. 382 tests pass.
**Decisions:** when edits came between the stored version and the sign-off in one late batch, they count as after the sign-off, so the tool errs towards "stale".
**Blocked / open:** re-run the live test on a fresh issue (PAY-1 is already QA Approved with the ₹50,000 text and its record holds the wrong binding). Steps 3–4 (webhook secret, Bitbucket webhook) still to do.

## 2026-12-16 — Claude — M2 code (capture in Jira and code)

**Done:** Committed the user's CODEOWNERS change (went into 3513d93). M2 code built test-first, deployed to development and the dev install upgraded (user approved): T-0501 status map; T-0206 issue trigger → versions + coalescing; T-0502 evidence on status change; T-0901 `changeguard` property + JQL index (`drift` is now an array); T-1601 AC field detection; T-0207 panel bootstrap and catch-up; T-0405/T-0407/T-0504 webhooks (static web trigger, HMAC, Bitbucket short hashes, merge/squash skip, PR evidence). 371 tests. App 3.2.0, Runs on Atlassian eligible.
**Decisions:** webhook secret = encrypted Forge variable `WEBHOOK_SECRET` until M4's project page; webhooks link only project keys already tracked; types.ts (draft) gained `CodeSource 'github'`, `AuditType 'code'`, `IssuePropertySummary.drift`.
**Blocked / open:** live checks need the user: PAY workflow statuses (In QA, QA Approved, PO Approved, UAT Passed), `WEBHOOK_SECRET`, a Bitbucket webhook on payment-service. **Pending (user, later): teammate access** and the types.ts review. T-0108 look.
**Next:** T-1603 seed script (issue keys PAY-100…140 need the key counter advanced), then the M2 exit check.

---

## 2026-12-16 — Claude — M0 close-out, M1 complete

**Done:** T-0109 closed (only T-0406 dropped). **M1 finished, task by task, each committed and pushed:** T-0201 normalise, T-0202 AC items, T-0203 snapshot + pure SHA-256, T-0204 coalesce, T-0205 record storage (caps, KVS port, memory fake), T-0301 diff, T-0302 classify + numbers, T-0303 fixtures, T-0401 link matcher, T-0402 path globs, T-0404 baseline, T-0403 code drift, T-0505 lifecycle, T-0601 rules R1–R17 + score, T-0602 golden via new `core/assess.ts`, T-0701 impact set. 314 tests, core coverage 98.6%.
**Decisions:** engine refinements logged in milestones.md (typo fixes cosmetic; R10 needs ≥ 15 added words; context rules need drift; R4 wording). `core/types.ts` (still DRAFT) gained `dismissal.version/prior`, `supersededBy`, `StaleSince` — include in the teammate review.
**Blocked / open:** **Pending (user, later): teammate access** (Forge space, Bitbucket, GitHub) and teammate review of `core/types.ts`. T-0108 needs the user's look at the timeline preview on PAY-1. P10/P12 live checks.
**Next:** M2 — T-0206 issue trigger, T-0207 bootstrap, T-0405/T-0407 webhooks, T-0501/T-0502/T-0504 evidence capture. Needs `forge install --upgrade` on the dev site (ask first).

---

## 2026-12-16 — Claude — T-0101, T-0108

**Done:** T-0101 closed: Bitbucket workspace `changeguard-demo` (private repo `payment-service`), Marketplace partner "ChangeGuard" and Devpost registration recorded in requirements §2. T-0108 spike: pure `timeline-model.ts` (stale run per lane, plain-language summary, 4 tests), sample data for both drift kinds, UI Kit `ui/Timeline.tsx` (Box/Inline/Stack/Lozenge/Tooltip + xcss, fixed-width columns, stale cells red **and** labelled), preview shown in the panel. `npm run check` and `forge lint` pass; deployed to development.
**Decisions:** primary bonus is Best Agents (Rovo); full scope stays. Teammate access is the user's job.
**Blocked / open:** **Pending (user, later): teammate access** (Forge developer space, Bitbucket workspace, GitHub repo). User to view PAY-1 and confirm the timeline reads well → then record the UI Kit vs Custom UI decision in implementation.md and close T-0108.
**Next:** T-0109 (close M0), then M1 (T-0201…, change engine, test-first).

---

## 2026-12-16 — Claude — external review applied

**Done:** Applied an independent review (Claude web, with sources) of the platform research: ADR-0002 amended (static web trigger, signature headers, truncated and new-branch pushes, limits, retries, TWG cross-check, simulated pushes for judges); requirements §7 P2–P6 and P8 corrected, P12 added; tasks T-0405 and T-0407 tightened, T-0408 added (TWG cross-check), notes on T-1104, T-1206, T-1404, T-1501, T-1502, T-1602.
**Decisions:** none new; ADR-0002 still holds.
**Blocked / open:** confirm the prize rule (one main + one bonus) on the Devpost rules page (it blocks automated reading); **choose the primary bonus and the scope cuts**; P12 live check.
**Next:** T-0108 timeline spike, then M1.

## 2026-12-16 — Claude + Kuntal — P8 Rovo, T-0107

**Done:** Rovo confirmed enabled on the org (Rovo access: no blocked apps; beta AI/Rovo features on). P8 recorded; T-0107 closed (all module questions answered).
**Next:** T-0108 timeline UI spike; P10 JQL number test (needs an issue with "1,00,000"); T-0109; then M1.

## 2026-12-16 — Claude — ADR-0002, T-0104, T-0105, T-0106

**Done:** Code changes will arrive through repository webhooks to a Forge web trigger ([ADR-0002](adr/0002-code-changes-via-webhooks.md)), the user's choice over polling or a second Bitbucket app. Rewrote T-0405 and T-0407, dropped T-0406, updated T-1301, T-1304 and T-1206, plus folder-structure, implementation and architecture notes. Created the private GitHub repo and pushed.
**Decisions:** ADR-0002. Bitbucket push events have no file lists → treated as material (PRD fallback).
**Blocked / open:** confirm Bitbucket's webhook signature header in M2; Rovo check (P8); JQL number test (P10).
**Next:** T-0108 timeline UI spike; P8/P10 live checks; T-0109; then M1 (engine), starting with T-0201.

## 2026-12-16 — Claude + Kuntal — T-0102 (done)

**Done:** Forge CLI 14.2.0 installed (keytar built with `--allow-scripts`); logged in; developer space "ChangeGuard Team" created; app "ChangeGuard AI" registered; deployed to development; installed on `kuntal1461.atlassian.net` (Jira). Company-managed Scrum space **Payments (PAY)** created; teammate invited as admin. **Hello panel verified on PAY-1.** Confluence is present on the site.
**Decisions:** removed `noEmit` from tsconfig (Forge's bundler needs output).
**Blocked / open:** code-drift fallback choice; Bitbucket workspace; Rovo on/off (P8); teammate to join the Forge developer space and GitHub repo; repo not yet on GitHub.
**Next:** P8 Rovo check, P10 JQL number test, T-0108 timeline UI spike, then T-0109 and M1 (engine).

## 2026-12-16 — Claude — T-0101 (partial), CODEOWNERS

**Done:** Recorded the dev site `kuntal1461.atlassian.net` in requirements.md §2. CODEOWNERS now names `@kuntal1461` as the owner of everything; the teammate is added when they join.
**Blocked / open:** Bitbucket workspace, Rovo on/off, `forge login`, code-drift fallback choice.
**Next:** After `forge login`: `forge register` → `forge deploy` → `forge install --site kuntal1461.atlassian.net`.

## 2026-12-16 — Claude — T-0103, T-0104, T-0105–T-0107, T-0110 (M0)

**Done:**
- Git repo on `main` with `.gitignore` (secrets, node_modules, Forge local files), `.nvmrc` (Node 22), Prettier.
- Tooling: TypeScript 6.0 (strict), Vitest 5, ESLint 10 + typescript-eslint, `npm run check`. CI workflow in `.github/workflows/ci.yml`.
- Layer rules enforced by ESLint (`eslint-plugin-boundaries` + core purity rules). Verified: 6 deliberate violations were caught (Forge import in core, `Date.now`, `new Date()`, `Math.random`, core → shared, feature → feature).
- Scaffold: `src/core/types.ts` (**DRAFT** contract), `src/shared/config/defaults.ts` (rules R1–R17, statuses, paths, caps), `src/shared/copy.ts`, hello issue panel (`src/features/issue-panel/`), `src/index.ts`, `manifest.yml` (no `app.id` yet), fixtures for worked examples A and B, CODEOWNERS (placeholders), PR template.
- Tests: 10 passing, including checks that the rule points reproduce 94 (example A) and 76 (example B).
- Platform research from the Forge docs → [requirements.md §7](requirements.md#7-platform-check-results-filled-in-by-m0).

**Decisions:**
- Built the scaffold by hand instead of `forge create`; `forge register` adds the app id later.
- TypeScript pinned to 6.0 (typescript-eslint does not support 7 yet); React 18 (required by `@forge/react`).

**Blocked / open:**
- **P1/P2 look like "no":** a Jira Forge app cannot take Bitbucket events, and cannot read GitHub/Bitbucket dev info. Code drift needs a fallback; **the user must choose** (requirements.md §7, "Code-drift fallback"; webhooks → web trigger suggested).
- P5: Teamwork Graph is read-only and as-the-user only → T-1502 (write findings) is probably impossible.
- `core/types.ts` needs the teammate's review before it is locked.
- CODEOWNERS has placeholders (`PERSON_A`, `PERSON_B`); replace them with real GitHub usernames.
- Waiting on the user: developer site URL, Bitbucket workspace, Rovo on/off, `forge login`.

**Next:**
1. User: create the accounts, run `forge login`, send the site URL.
2. Claude: `forge register` → `forge deploy` → user runs `forge install` → check the hello panel (T-0102).
3. Live checks: P8 (Rovo), P10 (JQL numbers), and a spike of the webhook fallback if chosen.
4. T-0108 UI spike, then T-0109, then M1 (engine).
