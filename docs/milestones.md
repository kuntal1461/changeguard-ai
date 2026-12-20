# ChangeGuard AI — Milestones

There is one release (see the [PRD](prd.md)). The milestones are the order we build it in, not separate releases. Each milestone ends with something you can demo on the dev site, so if time runs short the work done so far is still usable.

Task status lives in [features.md](features.md). This file lists only which tasks belong to which milestone, and the check that closes the milestone.

**Deadline:** Devpost submission by **Tue Dec 22, 2026, 3:00 pm EST = Wed Dec 23, 1:30 am IST**. Plan to submit by **Dec 22, 6:00 pm IST**, which leaves 7.5 hours of buffer.

## Timeline

| Milestone | Dates (2026) | Theme | Exit check (must pass to close) |
| --- | --- | --- | --- |
| M0 | Wed Dec 16 | Setup and platform checks | Hello panel deployed; every ⚑ platform question answered |
| M1 | Dec 16–17 | Change engine (pure TypeScript, unit-tested) | Golden tests: example A = 94 Critical, example B = 76 High |
| M2 | Thu Dec 17 – Fri Dec 18 | Capture in Jira and code | Edits, transitions and pushes on the dev site create versions, evidence and code events; JQL flag works |
| M3 | Fri Dec 18 | Issue panel and glance | PAY-102 and PAY-118 panels look like the demo script frames |
| M4 | Sat Dec 19 | Actions, project page, gate, audit | Full requirement-drift loop: edit → nudge → red → retest tasks → re-approve → green |
| M5 | Sun Dec 20 | Design docs, release, code connection | Design drift, release evidence pack and health card work on demo data |
| M6 | Sun Dec 20 – Mon Dec 21 | Rovo, MCP, Teamwork Graph | Rovo answers "Is release 2.4 ready?"; an MCP client lists the tools |
| M7 | Mon Dec 21 – Tue Dec 22 | Ship | Install link works on a clean site; video public; Marketplace ticket; Devpost submitted |

```mermaid
gantt
  dateFormat  YYYY-MM-DD
  title ChangeGuard AI build plan (single release)
  section Core
  M0 Setup & checks        :m0, 2026-12-16, 1d
  M1 Engine                :m1, 2026-12-16, 2d
  M2 Capture               :m2, 2026-12-17, 2d
  M3 Panel                 :m3, 2026-12-18, 1d
  M4 Actions & gate        :m4, 2026-12-19, 1d
  section Extended
  M5 Design & code conn.   :m5, 2026-12-20, 1d
  M6 Agents & graph        :m6, 2026-12-20, 2d
  section Ship
  M7 Ship                  :m7, 2026-12-21, 2d
```

## M0 — Setup and platform checks (Dec 16)

**Goal:** know what the platform allows before building on it.

Tasks: T-0101, T-0102, T-0103, T-0104, T-0105, T-0106, T-0107, T-0108, T-0109, T-0110

Exit check:
- [x] The hello panel renders on an issue on the dev site.
- [x] `npm test`, `npm run typecheck` and `npm run lint` pass.
- [~] "Platform check results" in [requirements.md](requirements.md) has an answer for every row. *(P1–P9, P11 answered; P10 and P12 need live checks in M2/M3.)*
- [x] Dropped FRs are marked `[-]` in features.md.
- [~] `core/types.ts` is agreed by both people and locked *(pending: teammate review, the user arranges it with teammate access)*; the folder structure and import-boundary lint are in place.

## M1 — Change engine (Dec 16–17)

**Goal:** all decision logic as pure, tested functions in `src/core/`, with no Forge imports (enforced by lint).

Tasks: T-0201, T-0202, T-0203, T-0204, T-0205, T-0301, T-0302, T-0303, T-0401, T-0402, T-0403, T-0404, T-0505, T-0601, T-0602, T-0701

Exit check:
- [x] Golden tests: example A = 94 / Critical with rules R1, R4, R5, R7, R8, R9, R11, R12; example B = 76 / High with R1, R13, R14, R7, R8, R9.
- [x] A typo fix is cosmetic and a test-only commit is minor; neither makes evidence stale.
- [x] Engine test coverage is at least 90% (lines). *(98.6% lines on `src/core`, Dec 16.)*

## M2 — Capture in Jira and code (Dec 17–18)

**Goal:** real events on the dev site flow into storage.

Tasks: T-0206, T-0207, T-0405, T-0406, T-0407, T-0501, T-0502, T-0504, T-0901, T-1601, T-1603

Exit check:
- [ ] The seed script builds PAY on an empty site.
- [ ] Editing PAY-102 three times in 2 minutes gives one version (coalesced).
- [ ] Moving PAY-102 to QA Approved records QA evidence with its version and code baseline.
- [ ] A push to the PAY-118 branch shows as a material, high-risk code event.
- [ ] `changeguardStale = "true"` finds the stale issues.

## M3 — Issue panel and glance (Dec 18)

**Goal:** the hero screen of the video.

Tasks: T-0503, T-0801, T-0802, T-0803, T-0804, T-0805, T-0806, T-0807, T-0902

Exit check:
- [ ] PAY-102 shows a red requirement lane after QA's marker, the diff with "1,00,000 → 50,000", and a score of 94 with every rule.
- [ ] PAY-118 shows a red code lane naming commit 7a8b9c and two payment files.
- [ ] The glance lozenge shows in the issue sidebar.
- [ ] Keyboard-only and dark-mode checks pass.

## M4 — Actions, project page, gate and audit (Dec 19)

**Goal:** close the loop from finding to fix, for one issue and for a release.

Tasks: T-0506, T-0603, T-0702, T-0703, T-0704, T-0903, T-0904, T-1001, T-1002, T-1003, T-1101, T-1102, T-1103, T-1104, T-1105, T-1106

Exit check:
- [ ] Demo script steps 3, 4, 7 and the release manager part of step 8 work end to end.
- [ ] Echoes find PAY-130 and the Payment limits spec.
- [ ] The release gate blocks a stale story and logs an override.
- [ ] The CSV export opens cleanly.

## M5 — Design docs, release and code connection (Dec 20)

Tasks: T-1201, T-1202, T-1203, T-1204, T-1205, T-1206, T-1301, T-1302, T-1303, T-1304

Exit check:
- [ ] Editing the linked design page turns developer and QA evidence amber, with a page-diff link.
- [ ] The release evidence pack for 2.4 is created as a Confluence page.
- [ ] The health card shows the share of linked commits; one inferred link is confirmed.
- [ ] Platform-dependent tasks are either working or marked `[-]` with the fallback in place.

## M6 — Rovo, MCP and Teamwork Graph (Dec 20–21)

Tasks: T-1004, T-1401, T-1402, T-1403, T-1404, T-1501, T-1502

Exit check:
- [ ] Every Rovo conversation starter in the PRD gets a correct answer with links.
- [ ] Creating retest tasks through Rovo asks for confirmation first.
- [ ] An MCP client lists and calls the ChangeGuard tools (screen-recorded for the video).
- [ ] The panel names the owning team of an echo (if Teamwork Graph access was confirmed).

## M7 — Ship (Dec 21–22)

Tasks: T-1602, T-1604, T-1701, T-1702, T-1703, T-1704, T-1705, T-1706

Exit check:
- [ ] Install link tested on a second, clean site with "Use demo data".
- [ ] Usability test: 5 of 5 people complete re-approval without help.
- [ ] Video is public on YouTube and under 5:00.
- [ ] Marketplace listing or review ticket link saved.
- [ ] Devpost submitted, with a confirmation screenshot saved in `docs/submission/`.

## Daily routine

1. Morning: run `/status` in Claude Code to see the milestone, open tasks and blockers.
2. Work task by task with `/next-task`, `/start-task T-xxxx` and `/finish-task T-xxxx`.
3. Evening: deploy to the dev site, walk through the demo script steps covered so far, and write blockers in the "Log" below.

## Schedule risk

The PRD puts all 49 FRs in one release, and there are 6 days. The order above puts everything the demo video needs (M1–M4) first. If a milestone slips by more than half a day, look at the log and decide openly what to do. Do not drop work silently: per the PRD, only platform-blocked FRs are dropped automatically.

## Log

| Date | Milestone | Note / blocker | Decision |
| --- | --- | --- | --- |
| 2026-12-16 | M0 | Project structure created | — |
| 2026-12-16 | M0 | Chose the lightweight architecture (feature folders on a pure core) | [ADR-0001](adr/0001-lightweight-feature-core-architecture.md); added T-0110 |
| 2026-12-16 | M0 | Platform docs research: P1 (Bitbucket events in the Jira app) and P2 (reading dev info) look like **no**. Code drift needs a fallback. | Decided: webhooks → Forge web trigger ([ADR-0002](adr/0002-code-changes-via-webhooks.md)); T-0405/T-0407 rewritten, T-0406 dropped |
| 2026-12-16 | M0 | External review of the platform research: web trigger must be `static`; Bitbucket signature/truncation details; TWG curated query can read dev artifacts as the user (new T-0408, P12); validator should read KVS; `app.rovo` needed for MCP; **prize rule: one main + at most one bonus** | **Open: choose the primary bonus prize and what to cut** |
| 2026-12-16 | M0 | Official rules verified (pasted by the user): one Grand Prize + one Bonus Prize per submission; ties broken by Technological Implementation; judges need detailed setup instructions; judging Jan 5 – Feb 3, 2027 | Recorded in requirements.md §1 |
| 2026-12-16 | M0 | User decision on prizes | **Primary bonus: Best Agents (Rovo agent).** Full scope stays: MCP, Teamwork Graph and the Marketplace listing are still built, in milestone order, after the core. |
| 2026-12-16 | M0 | M0 mostly closed: accounts, deploy, tooling, platform checks, T-0109 done; timeline spike deployed | **Pending (user, later):** teammate access (Forge space, Bitbucket, GitHub) and teammate review of `core/types.ts`; T-0108 visual check on PAY-1; P10/P12 live checks. M1 starts in parallel. |
| 2026-12-16 | M1 | Engine refinements found by running the worked examples through real code | (1) Rule 1: a spelling fix of ≤ 2 longer words is cosmetic, and "cosmetic" needs equal numbers. (2) R10 also needs ≥ 15 added words (else PAY-102's 4-word addition = +80% fires it). (3) Context rules R7–R9, R11, R12 count only when a drift rule fired (an untouched issue scores 0); drift rules listed first, matching the PRD's example order. (4) R4 reason names the words before the number ("Maximum transaction amount changed from 1,00,000 to 50,000"), not the PRD's paraphrase. architecture.md updated for (1) and (2). |
| 2026-12-16 | M1 | **M1 exit check passed**: all 16 M1 tasks done; golden 94 Critical / 76 High; typo fix and test-only commit stay at 0; core line coverage 98.6%; 314 tests; CI green on every push | Next: M2 (triggers, webhooks, evidence capture on the dev site). M2 adds modules and scopes, so the dev install needs `forge install --upgrade` (user's OK). |
| 2026-12-16 | M2 | Live PAY-1 test failed: the QA sign-off was not marked stale after the limit dropped to ₹50,000 | Cause: triggers ran about 1 minute late and read the issue's *current* text, so the after-approval edit was merged into the approved version; the panel's own first save had no editor ("unknown"), so trigger saves merged into it. Fix: read the Jira changelog in order (`core/evidence/history.ts`, `IssueRecord.lastHistoryId`), bind a sign-off to the version from before any later edit, end the merge window on a status change, never merge unknown-editor saves. Regression tests replay the live sequence (late and on time). architecture.md Step 0 added. |
| 2026-12-17 | M2 | Bitbucket webhook signatures never verified behind the Forge web trigger (body intact, known test key, no re-encoding matched) | ADR-0002 amended: also accept `?token=<WEBHOOK_URL_TOKEN>`, a separate encrypted variable from the signing secret, compared in constant time. Review fixes for the history logic: high-water mark moves only as far as handled, evidence is idempotent per `historyId` (types.ts optional field, teammate review), a failed history read throws for tracked issues, a recheck catches edits between reads, and field-name matching covers older entries. **Follow-ups (low):** page back past 100 changelog entries; keep the merge window closed across runs after a status change; code baseline as of the sign-off time; version times from Jira edit times. |
| 2026-12-17 | M2/M3 | Work split across agents: panel build (T-0801/0802, merged), seed script (T-1603, merged), rules review (findings fixed in 3d1c18b) | Seed gaps to close before the demo: (1) the webhook must return 202 before the seed's baseline phase; (2) PAY needs high-risk path `src/payment/**` (settings task T-1103) or PAY-118 scores 66, not 76 (R14); (3) real commit SHAs replace a1b2c3/d4e5f6/7a8b9c in the reasons; (4) the link is seeded as PAY-102 *blocks* PAY-104 (requirements.md said the reverse; the engine counts dependents that way); (5) the draw.io diagram on "Limit service design" is added by hand. tsconfig gains `rewriteRelativeImportExtensions` so Node runs the script; the Forge deploy still works. |
| 2026-12-17 | M4–M7 | Independent features built in parallel by agents while the user tests M2 live | Merged and deployed (4.5.0, 771 tests); tasks marked `[~]` until their live check. Design-doc tasks (T-1201 to T-1203) held for Confluence scope approval |
| 2026-12-18 | M2/M5 | Engine follow-ups from the code review (low): L1 changelog paging, L4 merge window across runs, L5 code snapshot as of the sign-off, L6 version times from Jira; T-1303 likely code areas in the panel | Done: changelog reads page back to the stored mark (cap 5 pages, audit note when hit, no merge); status changes since the latest version close the merge window across runs; late sign-offs take the code as of their own time; versions take Jira's edit time. Impact tab shows "Likely code areas" (file items without a PR) as their own group with a note. `JiraIssuesPort.getChangelog` now returns `{ histories, fromStart, complete }`. No change to `core/types.ts`. architecture.md Step 0 updated; docs/source not mirrored (engine detail only). |
| 2026-12-18 | M7 | T-1604 fresh-site audit: the AC field picked in project settings was silently ignored (only the site-wide detected field was used); a failed field lookup would have failed the first tracked change; panel copy pointed at a "QA Approved" status a fresh site lacks | Fixed in code with tests (`readTrackedIssue`, safer `ensureSetup`, copy). Changing a project's AC field makes the next change of each issue a new version. Live stopwatch run: docs/testing/fresh-site-checklist.md |
| 2026-12-18 | M2 | T-0405 done-when required `forge eligibility` to report Runs on Atlassian | Dropped: commit file lists come from the Bitbucket API (user's choice, ADR-0002 amendment 2), which needs egress. Rovo testing moved to the free Forge demo site one-atlas-o8r4w (free developer sites have no Rovo) |
| 2026-12-19 | M5/M7 | Live runs found code-path bugs: PR events before the push counted as unknown files; new-branch pushes linked parent commits; likely code areas hidden when no rule fired; gate override only inside History | Fixed with tests (7.11.0–7.13.0) and passed live. Bitbucket companion registered and installed on changeguard-demo (T-1304). |
| 2026-12-20 | M6/M7 | `rovo:mcp` (T-1404) not deployable with the Forge CLI (`app.rovo` block rejected) | MCP bonus not entered; MCP claims removed from the Devpost draft. Primary bonus stays Best Agents. |
| 2026-12-20 | M7 | Submitted to Codegeist 2026 on Devpost (https://devpost.com/software/changeguard-ai-rjlqs8). Video public on YouTube (4:30). Repo made public. Install link on INSTALL.md (Devpost link fields allow 255 characters). Privacy policy finalised. | T-1704 and T-1705 done; T-1701 open only for the second-site install test. |
| 2026-12-20 | M7 | Production deployed (2.0.0) with its own webhook secrets; no Bitbucket token or merge-check variables in production (demo repo specific). Demo site one-atlas-o8r4w switched from the development to the production install (Jira + Confluence) for the video, with the user's approval | kuntal1461 stays on development for fixes. Distribution link: user, developer console. |
