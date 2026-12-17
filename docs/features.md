# ChangeGuard AI — Features and tasks

This is the **single source of truth for work status**. Every functional requirement (FR-1 to FR-49) in the [PRD](prd.md) belongs to exactly one feature. Every feature is broken into tasks, and every task belongs to one milestone in [milestones.md](milestones.md).

**How to read a task line**

```
- [ ] **T-0203** `M1` Snapshot + SHA-256 hash … — *Done when:* … · *Needs:* T-0201
```

- `[ ]` open, `[~]` in progress, `[x]` done, `[-]` dropped (write the reason after it).
- `T-FFNN`: FF is the feature number, NN the task number.
- `M0`–`M7`: the milestone the task ships in.
- *Done when*: the check that proves it is finished. A task is not done until this check passes.
- *Needs*: tasks that must be done first.

Tasks marked **⚑ platform** depend on access that M0 confirms. If M0 shows the platform does not allow it, mark the task `[-]` and use the fallback the PRD's risks table gives.

## Feature map

| # | Feature | FRs | Milestones |
| --- | --- | --- | --- |
| F01 | Foundation and platform checks | — | M0 |
| F02 | Requirement versioning | FR-1, FR-2, FR-3, FR-4 | M1, M2 |
| F03 | Diff and materiality classifier | FR-10 | M1 |
| F04 | Code tracking and code drift | FR-9, FR-12, FR-33 | M1, M2 |
| F05 | Evidence and staleness | FR-6, FR-7, FR-8, FR-11, FR-16 | M1, M2, M3, M4 |
| F06 | Risk engine and rule feedback | FR-15, FR-29 | M1, M4 |
| F07 | Impact set and echoes | FR-13, FR-14 | M1, M4 |
| F08 | Issue panel and two-lane timeline | FR-17, FR-18, FR-19, FR-47, FR-48 | M3 |
| F09 | Glance status, JQL and notifications | FR-21, FR-22, FR-46, FR-49 | M2, M3, M4 |
| F10 | Remediation and test drafts | FR-23, FR-24 | M4, M6 |
| F11 | Project page, release gate, audit and settings | FR-20, FR-25, FR-26, FR-27, FR-28 | M4 |
| F12 | Design documents and release management | FR-36 to FR-41 | M5 |
| F13 | Code connection | FR-42 to FR-45 | M5 |
| F14 | Rovo agent and MCP | FR-30, FR-31 | M6 |
| F15 | Teamwork Graph | FR-32 | M6 |
| F16 | Zero-config start and demo data | FR-5, FR-35 | M2, M7 |
| F17 | Ship: Marketplace, video, submission | FR-34 | M7 |

---

## F01 — Foundation and platform checks

Goal: a deployed "hello" panel on the dev site, a working test setup, and a yes/no answer for every platform dependency before any feature work relies on it.

- [x] **T-0101** `M0` Create accounts: Atlassian developer account, a Jira + Confluence developer site with Rovo enabled, a Bitbucket Cloud workspace, a Marketplace vendor account, Devpost registration for Codegeist 2026. — *Done when:* you can log in to each, and the site URL and workspace name are recorded in [requirements.md](requirements.md#accounts-and-environments). *(Done Dec 16: site, Rovo, Bitbucket `changeguard-demo`, Marketplace partner and Devpost all set up. **Pending (user, later):** teammate access to the Forge developer space, Bitbucket workspace and GitHub repo.)*
- [x] **T-0102** `M0` Install the Forge CLI and `forge login` (you), then `forge register` on the hand-made scaffold (writes `app.id` into manifest.yml), `forge deploy` and `forge install` on the dev site. — *Done when:* a "Hello" ChangeGuard panel shows on an issue. · *Needs:* T-0101 *(Done Dec 16: panel shows on PAY-1 on kuntal1461.atlassian.net, development environment.)*
- [x] **T-0103** `M0` Tooling: TypeScript strict, Vitest, ESLint with the import-boundary rule from [folder-structure.md](folder-structure.md#2-the-dependency-rule), Prettier, `npm run test`, `npm run typecheck`, `npm run lint`, and CI (`.github/workflows/ci.yml`). — *Done when:* all three commands pass, and an import of `@forge/api` inside `core/` fails lint. *(Done Dec 16: typecheck, lint and 10 tests pass; 6 deliberate violations caught.)*
- [x] **T-0104** `M0` `git init`, `.gitignore` (node_modules, .env, forge tunnel files), private remote repo, first commit. — *Done when:* the remote shows the first commit. *(Done Dec 16: private repo https://github.com/kuntal1461/changeguard-ai, `main` pushed.)*
- [x] **T-0105** `M0` ⚑ platform: can one Forge app receive Bitbucket push and PR events and also run in Jira? Find the event names. — *Done when:* the answer and event names are written in requirements.md "Platform check results". *(Done: no, per docs → [ADR-0002](adr/0002-code-changes-via-webhooks.md) webhooks.)*
- [x] **T-0106** `M0` ⚑ platform: can the app read Jira development information (commits, branches, PRs, file lists) and deployment information for an issue, and with which API and scope? — *Done when:* a test call from a resolver returns data for a linked issue, or the answer "no" is recorded with the fallback. *(Done: no for integration data, per docs → ADR-0002 webhooks; deployment info likely no.)*
- [x] **T-0107** `M0` ⚑ platform: check `rovo:agent` + `action`, `rovo:mcp`, the Teamwork Graph API, `jira:workflowValidator` calling a function, the Bitbucket merge check module, and `@forge/bridge` opening Rovo chat from the panel. — *Done when:* each has a yes/no and a link to the doc page in requirements.md.
- [x] **T-0108** `M0` Decide the timeline rendering: UI Kit (`Box`, `Inline`, `xcss`) vs Custom UI for the panel. — *Done when:* a spike renders two lanes with three markers and the decision is noted in [implementation.md](implementation.md#ui-decision).
- [x] **T-0109** `M0` Mark every FR that M0 showed is impossible as dropped in this file (`[-]` with reason), following the PRD's risks table. — *Needs:* T-0105, T-0106, T-0107 *(Done Dec 16: only T-0406 is dropped (dev-info sync, P2). No FR is fully impossible: FR-33's Bitbucket events fall back to webhooks (ADR-0002); FR-45 merge check stays optional via a companion Bitbucket app (T-1304); FR-41 deployment drift is decided by the P12 live check (T-1206). P10 and P12 are re-checked live in M2/M3.)*
- [~] **T-0110** `M0` Scaffold the lightweight architecture: `src/core/types.ts` (IssueRecord, Version, AcItem, CodeEvent, CodeBaseline, Evidence, Assessment, ProjectConfig), `src/index.ts`, `shared/config/defaults.ts`, `test/fixtures/` stubs, `.github/CODEOWNERS` and a PR template, as described in [folder-structure.md](folder-structure.md). Create only the M0 folders. — *Done when:* both team members have reviewed and agreed `core/types.ts` (it is then locked), and CI passes. · *Needs:* T-0103 *(Scaffold done; `core/types.ts` is a DRAFT awaiting your teammate's review.)*

## F02 — Requirement versioning (FR-1 to FR-4)

- [x] **T-0201** `M1` `core/requirement/normalise.ts`: flatten ADF to plain text (one line per paragraph or list item); multi-value fields become sorted lists. — *Done when:* unit tests cover paragraphs, bullet and ordered lists, tables, mentions and empty fields. *(Done Dec 16: 15 tests; also headings, nested lists, hard breaks, inline cards, emoji, dates, code blocks and plain strings. 98% line coverage.)*
- [x] **T-0202** `M1` `core/requirement/ac-items.ts`: split acceptance criteria into items (per list item or per Given/When/Then block), keep ids by ≥ 60% similarity, give new ids to unmatched items, and fall back to a whole-field diff for free prose. — *Done when:* tests show that rewording AC-2 keeps "AC-2", that inserting an item gives a new id, and that prose falls back. *(Done Dec 16: also reorder, removed ids never reused, one old id per new item; similarity is a word Dice coefficient in `similarity.ts`, reused by rule 6. The threshold is passed in from `shared/config` because core imports nothing outside core.)* · *Needs:* T-0201
- [x] **T-0203** `M1` `core/requirement/snapshot.ts`: snapshot builder + SHA-256 hash over tracked fields; a new version only when the hash changes. — *Done when:* tests show that a status or assignee change gives no new version and a description change does. *(Done Dec 16: hash over a fixed field order; SHA-256 is pure TS in `core/util/sha256.ts`, tested against node:crypto.)* · *Needs:* T-0201
- [x] **T-0204** `M1` `core/requirement/coalesce.ts`: the same editor within 10 minutes, with no evidence bound to the previous version → replace it and increment `coalescedSaves`. — *Done when:* tests cover the same editor at 9 and 11 minutes, a different editor, and a version that has evidence. *(Done Dec 16: also exactly 10 min (not merged), clock skew, and an undo inside the window drops the in-between version.)*
- [x] **T-0205** `M1` `adapters/storage/records.ts` (+ `memory.ts` fake): read/write `issue:{projectKey}:{issueId}` in Forge storage, with caps (20 versions, 50 code events, 50 audit events, 10 echoes, 100 files per PR) and full text kept only for the latest and evidenced versions. — *Done when:* tests with an in-memory store adapter prove the caps hold and a 20-version record stays under the size limit. *(Done Dec 16: caps are pure in `core/record.ts`; `adapters/storage/` has `kv.ts` (Forge KVS port), `memory.ts`, `records.ts`. Evidenced versions are kept beyond 20; an over-limit record throws `RecordTooLargeError`.)*
- [~] **T-0206** `M2` `features/tracking/issue-trigger.ts` → `operations/record-requirement-change.ts`, on `avi:jira:created:issue` and `avi:jira:updated:issue`: fetch the issue as the app, build the snapshot, coalesce, store, and ignore the app's own events. — *Done when:* editing an issue's description on the dev site logs and stores a new version within 10 s. *(Code done Dec 16: `features/tracking/issue-trigger.ts` → `operations/record-requirement-change.ts` (+ `refresh-issue.ts`), deployed with `ignoreSelf`; 7 operation tests. Live check pending.)* · *Needs:* T-0203, T-0204, T-0205
- [x] **T-0207** `M2` Bootstrap on first panel open (FR-1 for old issues) and recompute on open if the stored hash or code cursor is behind. — *Done when:* opening an issue created before install shows "v1, first seen …". *(Code done Dec 16: `operations/open-issue.ts` via the panel resolver (asUser); records first-seen issues, catches up missed edits by comparing the stored version with the issue; property-write failures for read-only viewers are logged, not fatal. Deployed; live check pending. "Code cursor behind" recompute comes with the webhooks.)* *(Live Dec 16: PAY-1 panel showed "Story v1, first seen 16 Dec, 11:51" on first open.)* · *Needs:* T-0206

## F03 — Diff and materiality classifier (FR-10)

- [x] **T-0301** `M1` `core/requirement/diff.ts`: a line diff per field and per AC item, then a word diff inside changed lines. — *Done when:* tests produce struck/added spans for the PAY-102 v2→v3 text. *(Done Dec 16: LCS line diff → paired "changed" lines with word spans; numbers like 1,00,000 are single tokens; AC diffed per item id, prose falls back to the whole field.)*
- [x] **T-0302** `M1` `core/requirement/classify.ts` (+ `numbers.ts`): rules 1–6 (cosmetic, number set, condition words, obligation strength, AC added/removed or components/fix versions, similarity ≥ 90% editorial). Number parsing handles ₹1,00,000, 100,000, 100000, %, currency and units. Priority and labels never make evidence stale. — *Done when:* a table-driven test of at least 25 cases passes, including the typo fix (cosmetic) and PAY-102 (material: `100000 → 50000`, `+exempt`). *(Done Dec 16: 27-row table plus detail tests. Cosmetic also requires equal numbers (so 1.5% → 15% is material); "can't"/"cannot" count as "not"; currency is part of the number (INR/Rs = ₹); lakh/crore/k/million multipliers and units. `removedValues` holds removed numbers as written; condition phrases for echo search are decided in T-0703 (`echo-values.ts`).)* · *Needs:* T-0301
- [x] **T-0303** `M1` Fixture set in `test/fixtures/` (shared contract: change existing values only together) for PAY-102, PAY-118, a typo fix, a reword and a test-only commit, reused by every later engine test. — *Done when:* fixtures load in tests and are documented in their README. *(Done Dec 16: `small-changes.ts` (typo fix PAY-121, reword PAY-122 AC-2, test-only commit 9c0d1e). Golden test runs them through the real classifier. Rule 1 refined so a spelling fix is cosmetic (architecture.md Step 4). The commit's "minor" class is checked by the code classifier in T-04xx.)*

## F04 — Code tracking and code drift (FR-9, FR-12, FR-33)

- [x] **T-0401** `M1` `core/code/link-matcher.ts`: find issue keys in branch names, commit messages and PR titles (case rules, several keys, no false match on `PAY-1` inside `PAY-10`). — *Done when:* tests pass for 15 or more patterns. *(Done Dec 16: 16 patterns. Only known project keys match (so UTF-8/SHA-256 never do); upper-case in messages and PR titles, any case in branch names.)*
- [x] **T-0402** `M1` `core/code/paths.ts`: glob matching for minor-path and high-risk-path patterns, with the default minor paths from the PRD. — *Done when:* tests cover `test/`, `*.spec.ts`, `docs/`, `*.md`, CI files and `src/payment/**`. *(Done Dec 16: own glob dialect, no dependency; patterns without "/" match at any depth; `classifyFiles` gives minor/material + high-risk files; unknown file list = material, empty = minor.)*
- [x] **T-0403** `M1` `core/code/code-drift.ts`: classify code events after each piece of evidence (minor or material, high-risk flag). A merge whose head equals the approved baseline is not drift, and unknown file lists count as material. — *Done when:* tests reproduce worked example B and the "merge of the approved head" case. *(Done Dec 16: only QA/product/UAT evidence; files re-classified with current path settings; a commit in the baseline is not drift; the same commit as push and merge counts once.)* · *Needs:* T-0402
- [x] **T-0404** `M1` `core/code/baseline.ts`: code baseline model and capture: linked PRs with state and head SHA, plus the newest linked commit per branch. — *Done when:* evidence records hold a baseline in tests. *(Done Dec 16: `captureBaseline` = non-declined PRs + newest commit per branch; `inBaseline` for drift checks.)*
- [~] **T-0405** `M2` `features/tracking/code-webhook.ts` (Forge `webtrigger`, **`response.type: static`** to stay "Runs on Atlassian") → `operations/record-code-event.ts`: receive Bitbucket and GitHub push/PR webhooks; verify the HMAC-SHA256 signature of the raw body with the project's shared secret (Bitbucket `X-Hub-Signature: sha256=…`, GitHub `X-Hub-Signature-256`); deduplicate by commit sha / delivery id; reply fast (GitHub waits 10 s); link commits to issues by key; append code events; recompute ([ADR-0002](adr/0002-code-changes-via-webhooks.md)). — *Done when:* a push to `PAY-118-…` turns the code lane red in under 1 minute, an unsigned or wrongly signed call is rejected, a commit message with non-ASCII text still verifies, and `forge eligibility` still reports Runs on Atlassian. *(Code done Dec 16: `features/tracking/code-webhook.ts` (static web trigger: 202/401/500) → `operations/record-code-event.ts`; HMAC check in `adapters/code-hosts/signature.ts` (non-ASCII verified in tests); dedupe by delivery id and commit sha (prefix match: Bitbucket PR hashes are 12 chars); merge/squash commits of known PRs skipped; secret from the encrypted Forge variable `WEBHOOK_SECRET` until the project page lets admins set one (M4). Deployed 3.2.0, eligible for Runs on Atlassian. Live push check pending.)* · *Needs:* T-0401, T-0403
- [-] **T-0406** `M2` ~~Scheduled sync of Jira development information~~ — dropped: dev info from integrations is not readable by Forge apps (P2). Replaced by webhooks in T-0405 ([ADR-0002](adr/0002-code-changes-via-webhooks.md)).
- [x] **T-0407** `M2` `adapters/code-hosts/webhook-payloads.ts`: parse Bitbucket and GitHub payloads into code events. GitHub: file lists from `added`/`modified`/`removed` per commit (check in a real delivery; cap 100). Bitbucket: no file lists → files unknown → material (PRD fallback); a push lists at most 5 commits and sets `truncated`; a push that **creates a branch** can include older parent-branch commits → count only commits newer than the evidence and not already known, and flag truncated pushes for the cross-check (T-0408). — *Done when:* tests with recorded sample payloads from both hosts pass, including truncated and new-branch pushes. *(Done Dec 16 against payloads modelled on the GitHub/Bitbucket docs (`test/fixtures/webhooks/samples.ts`); replace with recorded deliveries once the demo repo is connected.)* · *Needs:* T-0405
- [ ] **T-0408** `M3` ⚑ platform Teamwork Graph cross-check: when the panel opens or a Rovo action runs (as the user), call the curated query `jiraWorkItemDevelopmentArtifacts` (linked PRs, commits, branches, builds, deployments) and merge anything the webhooks missed. — *Done when:* P12 is confirmed live, and a commit pushed while the webhook was off appears after opening the panel. If P12 fails, mark `[-]`. · *Needs:* T-0405, P12

## F05 — Evidence and staleness (FR-6, FR-7, FR-8, FR-11, FR-16)

- [x] **T-0501** `M2` `core/evidence/status-map.ts` + `shared/config/defaults.ts`: default status-to-evidence mapping by name ("In Progress" → dev-start, "QA Approved" → qa, "PO Approved" → product, "UAT Passed" → uat), overridable in config. — *Done when:* the mapping resolves on the dev site's workflow. *(Code done Dec 16: `core/evidence/status-map.ts` + changelog status parsing, tests pass. Live: Dec 16 the PAY workflow has In QA, QA Approved, PO Approved, UAT Passed (all reachable from any status); every name matches the default map.)*
- [x] **T-0502** `M2` Record evidence on a status transition (from the changelog in the update event) with version, code baseline, who, when and source. — *Done when:* moving PAY-102 to QA Approved stores QA evidence on the current version and baseline. *(Code done Dec 16 in the same operation; tested with fakes. Live check pending the QA Approved status in the PAY workflow.)* *(Live Dec 16, PAY-2: QA Approved stored QA evidence on v1 with the baseline; the ₹50,000 edit after it made it stale. Evidence now follows the Jira changelog order, so late triggers bind correctly.)* · *Needs:* T-0206, T-0404, T-0501
- [~] **T-0503** `M3` "Sign off this version" button with a role picker. — *Done when:* clicking it stores evidence as the signed-in user. *(Built Dec 17: `operations/sign-off-version.ts`; signs off as the resolver-context user, idempotent per version + code + role + user; "Re-approve current state" after a stale sign-off. Tests pass; deployed; live click pending.)* · *Needs:* T-0801
- [~] **T-0504** `M2` Evidence from PR opened and merged events (from the webhooks). *(Code done Dec 16: PR opened → `pr:N:opened`, merged → `pr:N:merged` (supersedes it), with version and code baseline. Live check with the webhook.)* — *Needs:* T-0405
- [x] **T-0505** `M1` `core/evidence/lifecycle.ts`: the lifecycle state machine (Valid → Stale → Valid/Superseded) with `staleCause` (requirement, code, design), dismiss with reason, supersede, undo. — *Done when:* tests cover every arrow in the PRD's lifecycle diagram. *(Done Dec 16: all 7 arrows plus possibly-stale, undo dismissal, undo re-approval. **types.ts changed (draft):** `dismissal.version` + `dismissal.prior`, `supersededBy`, `StaleSince`; flag for the teammate review. Code drift now starts after a dismissal's time.)*
- [ ] **T-0506** `M4` Hierarchy propagation: a material change to an epic marks its children's evidence "possibly stale" (amber). — *Done when:* editing the demo epic turns its child stories amber. · *Needs:* T-0502

## F06 — Risk engine and rule feedback (FR-15, FR-29)

- [x] **T-0601** `M1` `core/risk/rules/r01-….ts` … `r17-….ts` (one file per rule, registered in `rules/index.ts`) + `core/risk/score.ts`: rules R1–R17 with points, per-project weights, a cap of 100, a cap of 20 when the only change is editorial, bands, and a plain-language reason per fired rule. — *Done when:* each rule has at least one firing and one non-firing test. *(Done Dec 16: rules read a pure `RiskContext`; points come from shared/config. Drift rules are listed first, then context rules (R7–R9, R11, R12), which count only when a drift rule fired, so an untouched issue scores 0. R4 names the words before the number (see T-0602 note). A weight of 0 hides a rule.)*
- [x] **T-0602** `M1` `test/golden/`: worked example A scores 94 (Critical) and B scores 76 (High), with exactly the rules and reasons in the PRD. — *Needs:* T-0601, T-0303 *(Done Dec 16: `test/golden/assess.test.ts` runs both examples through the new `core/assess.ts`: 94 Critical and 76 High with exact rules, points and reasons, plus typo-fix and test-only-commit cases at 0. One reason differs from the PRD: R4 says "Maximum transaction amount changed from 1,00,000 to 50,000" (PRD: "Transaction limit …", a paraphrase no deterministic engine can produce).)*
- [ ] **T-0603** `M4` "Not relevant here" on each fired rule: lower that rule's weight by 0.25 for the project, log the change, and offer undo. — *Done when:* clicking it on R9 lowers the score and the change shows in history. · *Needs:* T-0804

## F07 — Impact set and echoes (FR-13, FR-14)

- [x] **T-0701** `M1` `core/impact/impact-set.ts` (pure part): from issue links, sub-tasks, children, Confluence remote links and PR files, build the impact set with suggested actions; tests that cover a changed AC item come first. — *Done when:* the PAY-102 fixture gives the impact set listed in the PRD. *(Done Dec 16: `core/impact/impact-set.ts`; wired into `assess` (impact only when a rule fired); golden test checks 3 tests, 1 sub-task, 1 dependent, 1 page, 2 files.)*
- [ ] **T-0702** `M4` Step 8 / R15: files of PRs merged against an older requirement version join the impact set as "Review". — *Needs:* T-0701, T-0502
- [ ] **T-0703** `M4` `core/impact/echo-values.ts` + `adapters/confluence/cql.ts` + `features/tracking/echo-worker.ts`: extract removed values, search both number forms with JQL `text ~` and with CQL, exclude the issue itself, cap at 10, run once per version through an async event queue, store the matched line. — *Done when:* on the demo site, PAY-102 v3 finds PAY-130 and the "Payment limits spec" page.
- [ ] **T-0704** `M4` ⚑ Check whether JQL text search matches "1,00,000" or only "100000", and adjust the queries. — *Done when:* the answer is in requirements.md and the echo queries follow it.

## F08 — Issue panel and two-lane timeline (FR-17, FR-18, FR-19, FR-47, FR-48)

- [~] **T-0801** `M3` `features/issue-panel/resolver.ts` + `view-model.ts`: `getPanelState(issueKey)` via `operations/get-change-impact.ts` reads as the user, filters out items the user cannot see, and returns the headline, timeline, tabs data and role. — *Done when:* a user without access to PAY-110 does not see it in the impact list. *(Built Dec 17 by the panel build agent: `operations/get-change-impact.ts`, `features/issue-panel/view-model.ts`, `adapters/jira/visibility.ts`; `getPanelState` reads as the user and drops linked issues the user cannot see, in one bulk call; Confluence pages are not filtered yet. Tests pass; deployed; live look pending.)*
- [~] **T-0802** `M3` Headline states: green "Sign-offs current", amber/red "QA sign-off is stale" with the cause sentence, grey "Not yet approved". — *Done when:* all three render from fixtures and the copy follows [design.md](design.md) (no "hash", "baseline" or "evidence" in the UI). *(Built Dec 17: red/amber/green/grey headlines with cause sentences, tested from engine-run PAY-102/PAY-118 fixtures (`test/fixtures/records.ts`). Live look pending.)*
- [~] **T-0803** `M3` `features/issue-panel/ui/Timeline.tsx`: a requirement lane, a code lane, evidence markers (Dev, PR, QA, PO, UAT), and the stale run drawn red with a text label. — *Done when:* PAY-102 and PAY-118 match the demo script frames. *(Dec 17: the panel now feeds Timeline.tsx real records; lane polish and the demo-frame check remain.)* · *Needs:* T-0108
- [~] **T-0804** `M3` Six tabs: What changed (with a version picker, FR-19), Code, Impact, Echoes, Risk, History. Lists collapse after 5 items. — *Done when:* each tab renders real data for PAY-102 and has a useful empty state. *(Built Dec 17: six tabs with a From/To version picker (default approved → current), collapse after 5, empty states. Numbers show unformatted ("100000 → 50000"), not "1,00,000 → 50,000" as in design.md: follow-up. Live look pending.)*
- [~] **T-0805** `M3` Editor nudge ("Your edit invalidated QA's sign-off on v2. Notify QA?") with a "Why did this change?" field, and the committer nudge. — *Done when:* the reason is saved on the version and shown in history. *(Built Dec 17: editor and committer nudges; reason saved on the version and shown in History; "Notify QA" adds one Jira comment as the user after confirmation, once per version + code (`notified:{issueId}`). Committer nudge needs the Bitbucket account id on commits. Live check pending.)*
- [ ] **T-0806** `M3` Role-aware default tab (QA → Impact/retest plan, PO → What changed, Dev → Code, release manager → project page link). — *Done when:* the role is inferred from evidence history and can be switched.
- [ ] **T-0807** `M3` Accessibility and polish: colour plus a word and an icon, full keyboard use, design tokens (dark mode), first-run tour, empty states. — *Done when:* a keyboard-only walkthrough of the panel works, and the panel looks right in dark mode.

## F09 — Glance status, JQL and notifications (FR-21, FR-22, FR-46, FR-49)

- [x] **T-0901** `M2` Write the `changeguard` issue property and index it with `jira:entityProperty` (`changeguardStale`, `changeguardDrift`, `changeguardRisk`, `changeguardBand`); the write must not create a new version. — *Done when:* `changeguardStale = "true"` returns PAY-102 in Jira search. *(Code done Dec 16: `jira:entityProperty` index deployed; the property holds `drift` as an array (types.ts `driftText` → `drift`); written only when it changes. Live JQL check pending.)* *(Live Dec 16: `changeguardStale = "true"` returned PAY-2.)*
- [~] **T-0902** `M3` `jira:issueContext` glance: a lozenge plus a one-line cause. — *Done when:* a new tester answers "is this approval valid?" from the sidebar in under 10 s. *(Built Dec 17: `features/glance` reads the stored record only (as the user); Stale/Check/Current/Not approved lozenge + one-line cause ≤ 90 chars. Deployed; the 10-second tester check is pending.)*
- [ ] **T-0903** `M4` Severity policy: Low → panel only; Medium → + JQL flag; High/Critical → + one comment mentioning the stale approvers, idempotent per version and baseline. — *Done when:* repeating an edit does not post a second comment.
- [ ] **T-0904** `M4` Ready-made filters "Stale approvals" and "Code changed after QA": show the JQL and create a saved filter after confirmation. — *Done when:* the filter can be added as a board quick filter.

## F10 — Remediation and test drafts (FR-23, FR-24)

- [ ] **T-1001** `M4` `features/remediation/` + `operations/create-remediation-tasks.ts`: create retest tasks: one Task per affected test, linked with "relates to", idempotent per version + baseline, after confirmation. — *Done when:* clicking twice creates the tasks once.
- [ ] **T-1002** `M4` Request re-approval: an ADF comment that mentions the stale approvers and includes the drift summary and the editor's reason.
- [ ] **T-1003** `M4` Re-approve current state, mark as non-material (reason required), undo both; all logged. — *Done when:* the PAY-102 panel goes red → green → (undo) red, with history entries.
- [ ] **T-1004** `M6` Draft test updates: the panel button opens the ChangeGuard Rovo agent with a prepared prompt; `draftTestUpdates` returns the changed AC items for the agent to write Given/When/Then. — *Done when:* Rovo returns a premium-customer test draft for PAY-102. · *Needs:* T-1402

## F11 — Project page, release gate, audit and settings (FR-20, FR-25 to FR-28)

- [ ] **T-1101** `M4` `jira:projectPage` release readiness: one card per unreleased fix version with counts by band, drift type and role. — *Done when:* "Release 2.4: 3 stale approvals (2 requirement, 1 code), 2 Critical" shows on demo data.
- [ ] **T-1102** `M4` Stale evidence table with filters (version, band, role, drift type); each row opens the issue.
- [~] **T-1103** `M4` Settings (project admins only): status mapping, AC field, rule weights, minor/high-risk paths, release gate on/off and target status. Stored in `config:{projectKey}`. *(Built Dec 17: `features/project-settings` (jira:projectSettingsPage); server-side ADMINISTER_PROJECTS check, validated save to `config:{projectKey}`; a saved `src/payment/**` makes PAY-118 score 76 High (R14). The AC-field setting is stored but the engine still reads `config:global`; the release-gate fields wait for the validator. Live check pending.)*
- [ ] **T-1104** `M4` ⚑ platform `jira:workflowValidator` release gate: reads stored state only, blocks the chosen transition while High/Critical evidence is stale, and logs overrides with a reason. — *Done when:* moving PAY-102 to "Ready for Release" is blocked with the PRD's message. · *Needs:* T-0107 *(Use a **function that reads KVS**, not a Jira expression on the issue property: users who can edit the issue could overwrite the property through REST. Validator is Preview; test in a company-managed project.)*
- [ ] **T-1105** `M4` Audit history per issue (versions, baselines, evidence, reasons, dismissals, remediations).
- [ ] **T-1106** `M4` CSV audit export per fix version. — *Done when:* the CSV opens in a spreadsheet with one row per evidence item.

## F12 — Design documents and release management (FR-36 to FR-41)

- [ ] **T-1201** `M5` Track design artifacts: Confluence pages from remote links (page version number) and repo files (`*.puml`, `*.mmd`, `*.drawio`, `docs/architecture/**`) with their commit.
- [ ] **T-1202** `M5` "Design review" sign-off role; design drift in both directions; rule R16; a link to the Confluence version compare. — *Done when:* editing the demo design page turns QA evidence amber.
- [ ] **T-1203** `M5` Suggest design docs with CQL (epic, component, summary keywords); the user confirms the link.
- [ ] **T-1204** `M5` Release evidence pack per fix version as a Confluence page or CSV, after confirmation.
- [ ] **T-1205** `M5` Release notes draft from versions and change reasons, editable before publishing.
- [ ] **T-1206** `M5` ⚑ platform Deployment drift: compare deployed commits with approved baselines; rule R17. If deployment info is unavailable, the feature hides itself. · *Needs:* T-0106 *(P3: deployment info likely not readable; if confirmed, mark `[-]` and hide the feature.)* *(Update from the external review, Dec 16: the Teamwork Graph curated query returns deployments, so this may be possible after all; depends on P12.)*

## F13 — Code connection (FR-42 to FR-45)

- [ ] **T-1301** `M5` Connection health card: connected repos (webhooks received recently), the share of recent commits linked to issues, and setup steps with the web trigger URL and shared secret to copy into Bitbucket/GitHub ([ADR-0002](adr/0002-code-changes-via-webhooks.md)).
- [ ] **T-1302** `M5` Link inference for unlinked commits and PRs: the five signals, a confidence level, confirm/reject (reject is remembered), confirmed links added as remote links.
- [ ] **T-1303** `M5` Component-to-code map from linked PR history → "likely code area" in the impact set.
- [ ] **T-1304** `M5` ⚑ platform Bitbucket merge check: warn on a missing issue key (block if the team chooses), and warn when a merge will make QA's sign-off stale. · *Needs:* T-0107 *(Optional: needs a companion Bitbucket Forge app, see ADR-0002 option B. Build only if time allows.)*

## F14 — Rovo agent and MCP (FR-30, FR-31)

- [ ] **T-1401** `M6` `operations/`: the eight shared operations (one file each) as plain functions over the engine and store, used by the panel, Rovo and MCP. — *Done when:* unit tests call all eight on fixtures.
- [ ] **T-1402** `M6` Eight `action` modules (GET for reads, CREATE for `createRemediationTasks`) with clear descriptions and inputs. — *Done when:* Rovo asks for confirmation before creating tasks.
- [ ] **T-1403** `M6` `rovo:agent` "ChangeGuard": a prompt covering version-bound evidence and both drift types, conversation starters from the PRD, and citation of issue keys, commit ids and rule ids. — *Done when:* "Is release 2.4 ready?" gets a correct answer with links.
- [ ] **T-1404** `M6` ⚑ platform `rovo:mcp` exposing the eight actions as tools; enable it for the installation in admin; call the tools from an MCP client at `https://mcp.atlassian.com/forge/<appId>`. — *Done when:* an MCP client lists the tools and `list_stale_approvals` returns PAY data. Record the result for the video. *(Add `app.rovo` to the manifest together with `rovo:mcp`: apps without it cannot deploy from Jan 5, 2027, which falls inside the judging period.)*

## F15 — Teamwork Graph (FR-32)

- [ ] **T-1501** `M6` ⚑ platform Consume owners and teams for impact items and echoes ("notify the Checkout team"). · *Needs:* T-0107 *(Teamwork Graph scopes need an org admin to install the app; asUser only.)*
- [ ] **T-1502** `M6` ⚑ platform Publish ChangeGuard findings into the graph. *(The TWG API itself is read-only; writing needs a separate `graph:connector` module. Lowest priority: do only if time allows.)*

## F16 — Zero-config start and demo data (FR-5, FR-35)

- [x] **T-1601** `M2` First-run detection: find the AC field by name, map statuses by name, and write `config:global` defaults on install. — *Done when:* a fresh project needs no settings for the first tracked change. *(Code done Dec 16: `operations/setup.ts` finds the AC field by name (re-checks daily if missing); statuses map by name; project config falls back to defaults. Live check pending.)* *(Live Dec 16: PAY tracked changes and mapped QA Approved with no settings.)*
- [ ] **T-1602** `M7` "Use demo data" button in the panel/project page that builds the PAY content on the judge's site (after confirmation). *(Include **simulated signed code pushes** (a "Simulate a push" demo action or a script that posts signed sample payloads to the web trigger), so judges can see code drift without configuring a repo webhook.)*
- [~] **T-1603** `M2` `scripts/seed-demo.ts`: build the PAY project, issues, links, fix version 2.4, the Confluence page, and the Bitbucket `payment-service` repo with branches, commits and PRs #41 and #57 (see [requirements.md](requirements.md#demo-data)). — *Done when:* a run on an empty site reproduces both worked examples. Build it early: every later milestone is tested on this data. *(Built Dec 17 by the seed build agent: `scripts/seed-demo.ts` + `scripts/seed/` (pure plan, tested; thin REST executors). Dry run by default (56 steps), `--check` read-only, `--apply` writes, `--phase=setup,baseline|drift`. Never run against a real site yet: the user runs it with their own token. See scripts/README.md.)*
- [ ] **T-1604** `M7` Fresh-site install test: from install to the first tracked change in under 2 minutes, with no setup.

## F17 — Ship (FR-34 and submission)

- [ ] **T-1701** `M7` `forge lint` clean, minimal scopes, deploy to the production environment, create the distribution install link, and test it on a second clean site.
- [ ] **T-1702** `M7` Marketplace: listing copy, screenshots (timeline as hero), privacy policy, support contact, data-security answers; submit for review and keep the ticket link.
- [ ] **T-1703** `M7` Usability test with 5 new people using the PRD's task script; record times and fix the top 3 issues.
- [ ] **T-1704** `M7` Demo video under 5 minutes following the PRD script; uploaded to YouTube as public.
- [ ] **T-1705** `M7` Devpost form: category, bonus entries with evidence, explanation, install link, judge instructions. Submit before **Dec 22, 2026, 3:00 pm EST (Dec 23, 1:30 am IST)**.
- [ ] **T-1706** `M7` Competitive check: search the Marketplace for "suspect link", "requirement change", "approval" and "commits after approval", and update the PRD's table.
