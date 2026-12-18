# ChangeGuard AI — Product requirements (PRD)

> Split from [the v3 master document](source/ChangeGuard-AI-PRD-and-architecture-v3.md) without changes. If the two disagree, update both. See also: [architecture](architecture.md), [design](design.md), [features](features.md).

## Summary

ChangeGuard AI is a Forge app for Jira that flags when either the requirement or the code changes after work was built, tested or approved. It tells the team exactly which sign-offs are no longer valid and what to do about it. Its core idea is **version-bound evidence**: a development start, a QA pass or a product sign-off covers one version of the requirement and one state of the code, not the ticket forever.

**Problem.** Once a story is marked QA Approved, two kinds of change slip past the approval:
- **Requirement drift.** Someone edits the description or acceptance criteria. The code, the tests and the sign-off now describe an older requirement.
- **Implementation drift.** Someone pushes or merges more commits for the story. QA approved code that is no longer the code being shipped.

In both cases the approval stays green. The old value often lives on in other tickets and specs as well. Teams find out in UAT or production.

**Who it is for.** Agile software teams on Jira Cloud: QA leads, product owners, developers, engineering managers, release managers and auditors. It matters most in regulated domains (payments, healthcare, automotive), where an approval must be traceable to exactly what was approved.

**What it does, in one line.** At every evidence checkpoint, snapshot the requirement and the linked code. Then detect every later change on either side, mark the affected evidence stale, find the work and the places still carrying the old value, score the risk with explainable rules, and drive the fix through Jira, Rovo and an optional release gate.

**Target.** Codegeist 2026, category *Apps for Software Teams*, with bonus entries for Rovo agents, Marketplace, Teamwork Graph and MCP. Submission deadline: Dec 22, 2026, 3:00pm EST (Dec 23, 1:30am IST).

---

## Goals, non-goals and success metrics

The product succeeds if no approval silently outlives the requirement or the code it approved.

**Goals**

1. Detect every material requirement change within seconds of the edit.
2. Detect every code change linked to the issue (commit, PR update, merge) after a sign-off.
3. Bind each piece of evidence (development start, PR, QA, product, UAT) to the exact requirement version and code baseline it covered.
4. Show, inside the Jira issue, which evidence is stale and why, what changed, which work and code are affected, and where the old value still appears.
5. Explain every risk score as a list of rules that fired, with points per rule.
6. Turn the finding into action: retest tasks, test drafts, a re-approval request, a recorded dismissal, or a blocked release.
7. Let people and other agents ask questions across a project, through Rovo and MCP.
8. Work on a fresh Jira site with no configuration.

**Non-goals**

- Reading source code to judge whether it satisfies the requirement. ChangeGuard uses code *metadata* (commits, PRs, branches, file paths, times), never an LLM review of the code. This is a design decision, not something deferred: it would be unreliable and charged per run.
- Replacing a test management tool such as Xray or Zephyr.
- Blocking Jira transitions by default. The release gate is opt-in per project.
- Supporting Jira Data Center or Server.

**Success metrics**

| Metric | Target | How it is measured |
| --- | --- | --- |
| Requirement change detection latency | Under 10 s from edit to panel update (after the coalescing window closes) | Trigger timestamp vs Jira changelog timestamp |
| Code change detection latency | Under 1 min for Bitbucket events; under 15 min through Jira development information | Commit time vs evidence update time |
| Stale evidence caught before release | 100% of evidence followed by a material requirement or code change | Audit log of evidence, versions and code baselines |
| False alarms | Under 10% of alerts | Dismissals as non-material plus "Not relevant" rule feedback |
| Alerts per editing session | 1 per session, not 1 per save | Versions per editor per 10-minute window |
| Time to impact answer | Under 1 min, down from about 30 min of manual checking | Demo walkthrough and pilot feedback |
| Retest precision | Only tests covering changed AC items listed, where tests reference AC ids | Retest plan size vs all linked tests |
| Remediation adoption | At least 50% of stale alerts end in a task or re-approval | Remediation actions per alert |
| Time to first value | Under 2 min from install to first tracked change, no setup | Fresh-site install test |
| Code link coverage | At least 90% of recent commits linked to an issue after link inference | Connection health card |
| Glance answer | A new user answers "is this approval still valid?" in under 10 s | Usability test with 5 people |
| Unaided task completion | 5 of 5 testers re-approve and create retest tasks without help | Usability test with 5 people |

The targets are proposals for the pilot, not measured baselines.

---

## Personas and user stories

Six roles feel the pain of silent change. QA leads feel it first.

| Persona | Pain today | What ChangeGuard gives them |
| --- | --- | --- |
| QA lead | Signs off a story, then the story or its code changes, and the sign-off still shows green | An alert that their sign-off is stale, saying whether the requirement or the code changed, plus a retest plan narrowed to the changed criteria |
| Product owner | Edits a story late without knowing what was already built and tested | An instant nudge saying what the edit invalidated, and a place to record why |
| Developer | Learns of the changed rule from a failed UAT; pushes a "small fix" after QA without knowing it voids the sign-off | An alert when the story changes after they started, and a warning that their new commit made QA's sign-off stale |
| Release / engineering manager | Cannot tell which "approved" items in a release are really approved | Readiness per fix version, and an optional release gate |
| Compliance / audit | Cannot prove what exactly was approved | An exportable record of every requirement version, code baseline, approval and dismissal |
| Other agents and tools | No reliable signal on whether a ticket's approvals are current | The same checks as Rovo actions and MCP tools |

**User stories**

Requirement side

1. As a QA lead, when a story I approved changes, I see in the issue that my approval is stale and why.
2. As a QA lead, I get a list of the tests that need rerunning, narrowed to the changed acceptance criteria when tests reference them, and I can create retest tasks in one click.
3. As a product owner, right after I save a material change, I see what it invalidated and can notify the approvers and record my reason.
4. As a product owner, I can mark a change as non-material with a reason, so the approval stays valid and the decision is audited.
5. As anyone, when a number or rule changes, I see where the old value still appears in other issues and Confluence pages.
6. As a product owner, a material change to an epic flags its child stories for review.

Code side

7. As a QA lead, when commits linked to a story land after my sign-off, I see that my approval covers older code, which commits came after it, and which files they touched.
8. As a developer, when I push to a story that QA already approved, the panel and the PR's Jira link tell me I have made the sign-off stale.
9. As a developer, when the requirement changes after my code was merged, I see which files implemented the old rule.
10. As a team lead, changes that touch only tests or docs do not make approvals stale, and changes to high-risk paths (for example `payment/`) raise the risk.

Approval, release and audit

11. As an approver, I can re-approve the current requirement version and code from the panel, which records new evidence.
12. As a release manager, I see readiness per fix version and every issue with stale evidence, sorted by risk.
13. As a release manager, I can switch on a gate that stops an issue reaching "Ready for Release" while High or Critical evidence is stale.
14. As an auditor, I export the evidence record for a release.

Agents

15. As anyone, I can ask the ChangeGuard Rovo agent "what changed since QA sign-off in PAY?" and get an answer with issue links.
16. As a QA lead, I can ask Rovo to draft updated test cases for the changed criteria.
17. As an external AI agent, I can call ChangeGuard tools over MCP to check whether a ticket's approvals are current.
18. As a manager, I see who owns the affected work, pulled from Teamwork Graph.

---

## Core concepts

Twelve terms carry the whole product, and every screen and rule uses them.

- **Tracked fields.** The parts of an issue that define the requirement: summary, description, acceptance criteria (a custom field found automatically by name, or configured), components, fix versions, priority and labels. Status, assignee and comments are not part of the requirement.
- **Requirement version.** A snapshot of the tracked fields as normalised text, with a SHA-256 hash. A new version is recorded only when the hash changes. Saves by the same person within a 10-minute window are merged into one version.
- **Acceptance criterion item.** One numbered criterion (AC-1, AC-2 …) split out of the acceptance criteria field. Each item gets a stable id, kept across rewording by matching on similarity. Diffs, impact and retest plans work per item.
- **Linked code.** Commits, branches and pull requests linked to the issue by its key (in a branch name, commit message or PR title), as Jira's development integration already does.
- **Code baseline.** The state of the linked code at a moment: the set of linked PRs with their state and head commit, plus the newest linked commit on each branch.
- **Evidence checkpoint.** A moment when someone relied on the requirement and the code. ChangeGuard records five kinds: development started, PR linked or merged, QA passed, product approved and UAT passed. Each records who, when, how (a status transition, a PR event or the panel button), **which requirement version** and **which code baseline** it covered.
- **Stale evidence.** Evidence that no longer matches, for one of two reasons:
  - *requirement drift*: a material change to the requirement after the evidence;
  - *implementation drift*: material code activity after the evidence (new commits, a PR updated or merged).

  Stale evidence leaves this state in one of three ways: re-approved on the current state, dismissed as non-material with a reason, or superseded by newer evidence in the same role.
- **Material code change.** A linked commit or PR update after the evidence that touches at least one file outside the "minor" path patterns. The defaults for minor paths are tests, docs, `*.md` and CI configuration, and each project can change them. Changes that touch only minor paths are recorded but do not make evidence stale.
- **Design artifact.** A design or UML document linked to the issue: a Confluence page (with its page version) or a design file in the repo (with its commit). Design review evidence binds the requirement version and the design artifact version.
- **Impact set.** The items that may need work because something changed: test issues, sub-tasks, dependent issues, child issues, linked Confluence pages, and the files touched by linked PRs. Each carries a suggested action (retest, review, check).
- **Echo.** Another issue or Confluence page that still contains a value the requirement change removed, for example "1,00,000" after the limit became 50,000.
- **Risk score.** A 0–100 score from deterministic rules, each with fixed points, a project weight and a plain-language reason. Bands: Low under 30, Medium 30–59, High 60–79, Critical 80 and above.

**Approval lifecycle** (states of one piece of version-bound evidence)

```mermaid
stateDiagram-v2
  [*] --> Valid: evidence recorded on requirement vN and code baseline Cn
  Valid --> Valid: cosmetic or editorial edit, or tests/docs-only commit
  Valid --> Stale: material requirement change (requirement drift)
  Valid --> Stale: material code change (implementation drift)
  Stale --> Valid: dismissed as non-material (reason recorded)
  Stale --> Superseded: re-approved on the current requirement and code
  Valid --> Superseded: newer evidence in the same role
  Superseded --> [*]
```

Evidence stays valid through typo fixes, rewording and test-only commits. A material change on either side makes it stale until someone re-approves the current state or records why the change does not matter.

---

## Functional requirements

Every requirement below ships in the single release. Five depend on platform access: MCP (FR-31), Teamwork Graph (FR-32), deployment drift (FR-41), the merge check (FR-45) and real-time Bitbucket events in FR-33. If access is refused, that requirement is dropped or falls back as the risks table describes, and nothing else changes.

| ID | Area | Requirement |
| --- | --- | --- |
| FR-1 | Tracking | Start tracking an issue when it is created, or when its panel is first opened, by storing version 1 |
| FR-2 | Tracking | On every issue update, rebuild the snapshot, compare hashes and store a new version when they differ |
| FR-3 | Tracking | Coalesce saves by the same editor within 10 minutes into one version |
| FR-4 | Tracking | Split acceptance criteria into stable items (AC-1, AC-2 …) |
| FR-5 | Tracking | Zero-config start: map workflow statuses to evidence kinds by name, find the acceptance criteria field by name, and offer "Use demo data" |
| FR-6 | Evidence | Record evidence when the issue moves into a mapped status (e.g. "In Progress" → development started, "QA Approved" → QA, "PO Approved" → product, "UAT Passed" → UAT) |
| FR-7 | Evidence | Record evidence from a "Sign off this version" button in the panel, with a role |
| FR-8 | Evidence | Record evidence when a linked PR is opened or merged |
| FR-9 | Evidence | Capture the code baseline with every piece of evidence |
| FR-10 | Analysis | Compute a diff per field and per AC item between the evidence version and the current one, and classify it (cosmetic, editorial, material) |
| FR-11 | Analysis | Mark evidence stale after a material requirement change |
| FR-12 | Analysis | Mark evidence stale after a material code change: linked commits, PR updates or merges after the evidence that touch files outside the minor-path patterns |
| FR-13 | Analysis | Build the impact set from issue links, sub-tasks, child issues, Confluence remote links and the files touched by linked PRs |
| FR-14 | Analysis | Echo search: find issues (JQL text search) and Confluence pages (CQL) that still contain a removed value |
| FR-15 | Analysis | Compute an explainable risk score with the rules in the risk engine section, including project weights from rule feedback |
| FR-16 | Analysis | Hierarchy propagation: a material change to an epic marks its children's evidence "possibly stale" (amber, quick check) |
| FR-17 | Experience | Issue panel: a two-lane timeline (requirement versions and code activity, with evidence markers), a headline state, tabs and actions |
| FR-18 | Experience | Editor nudge: after a material requirement change, show the editor what it invalidated, offer "Notify approvers" and ask for a one-line reason. After a material code change, show the committer the same in the panel. |
| FR-19 | Experience | Compare any two requirement versions in the "What changed" tab |
| FR-20 | Experience | Project page: readiness per fix version, and issues with stale evidence filterable by version, band, role and drift type |
| FR-21 | Experience | Severity-based notification: Low shows in the panel only, Medium also sets the JQL flag, High and Critical also comment and mention the stale approvers |
| FR-22 | Experience | Write a summary to an issue property so JQL can find stale issues (e.g. `changeguardStale = "true"`, `changeguardDrift = "code"`) |
| FR-23 | Action | Remediation: create linked retest tasks, post a re-approval request comment, re-approve, or dismiss with a reason, all after user confirmation |
| FR-24 | Action | Rovo drafts updated or new test cases (Given/When/Then) for changed AC items; a person confirms before anything is created |
| FR-25 | Action | Opt-in release gate: a workflow validator blocks a chosen transition while High or Critical evidence is stale; an override needs a reason |
| FR-26 | Governance | Audit history per issue: versions, code baselines, evidence, change reasons, dismissals, remediations |
| FR-27 | Governance | Audit export (CSV) per fix version |
| FR-28 | Governance | Per-project settings: status-to-evidence mapping, acceptance criteria field, rule weights, minor-path and high-risk-path patterns, release gate |
| FR-29 | Governance | "Not relevant here" feedback on each fired rule, which adjusts that rule's weight for the project and is logged |
| FR-30 | Agents | Rovo agent with actions over the same engine |
| FR-31 | Agents | MCP server exposing the same operations as tools (depends on platform access) |
| FR-32 | Integrations | Teamwork Graph enrichment: owners and teams of affected items and echoes (depends on platform access) |
| FR-33 | Integrations | Code connector: Bitbucket Cloud through Forge events; GitHub and GitLab through Jira development information |
| FR-34 | Distribution | Marketplace listing submitted for review |
| FR-35 | Distribution | Seed script and in-app demo data that build the PAY demo project, including linked commits and PRs |
| FR-36 | Design & release | Track linked design documents (Confluence pages including diagram macros; repo files `*.puml`, `*.mmd`, `*.drawio`, `docs/architecture/**`) with their version; a "design review" sign-off binds the requirement version and the design doc version |
| FR-37 | Design & release | Design drift: a requirement change after design review makes it stale and lists the doc as "Update"; a design doc change after development or QA marks that evidence "possibly stale" and links the page diff |
| FR-38 | Design & release | Suggest design docs to link when none are linked (Confluence search by epic, component and summary keywords); the user confirms |
| FR-39 | Design & release | Release evidence pack per fix version, as a Confluence page or CSV, created after confirmation |
| FR-40 | Design & release | Release notes draft from the release's requirement versions and change reasons |
| FR-41 | Design & release | Deployment drift: compare deployed commits from Jira deployment information with the approved code baselines, and flag deployed code that QA never approved |
| FR-42 | Code connection | Connection health card: hosts connected, share of recent commits linked to issues, and setup guidance |
| FR-43 | Code connection | Link inference for commits and PRs without issue keys, with a confidence level; confirmed links stored and added as remote links |
| FR-44 | Code connection | Component-to-code map learned from linked PR history, giving a "likely code area" for issues with no linked code |
| FR-45 | Code connection | Bitbucket merge check: warn about (or, if the team chooses, block) PRs without an issue key, and warn when a merge will make QA's sign-off stale |
| FR-46 | Usability | Status at a glance in the issue context sidebar, with a lozenge and a one-line cause |
| FR-47 | Usability | Role-aware default view in the panel (QA, product owner, developer, release manager) |
| FR-48 | Usability | Plain-language copy, progressive disclosure, first-run tour, useful empty states, undo where possible, colour never the only signal, full keyboard use |
| FR-49 | Usability | Ready-made JQL filters ("Stale approvals", "Code changed after QA") offered for boards and saved filters |

**Non-functional requirements**

- Runs entirely on Forge, with no external servers or third-party AI keys.
- Reads data as the user in the UI and the agent, and as the app only in background triggers, the scheduled code sync and the validator.
- Ignores its own updates, so it never loops on its own writes.
- Keeps per-issue history bounded (last 20 versions, last 50 code events, last 50 audit events).
- Works on a fresh site with no configuration. Judges will install it cold.

---

## Further problem areas analysed

Three more pains sit next to the core problem. Each one makes approvals untrustworthy in its own way. All three are in the single release.

### 1. Design documents, UML and release management

**Problem.** Design lives in Confluence pages (often with draw.io, Gliffy or PlantUML diagrams) or in the repo (`*.puml`, `*.mmd`, `*.drawio`, `docs/architecture/**`). Nobody knows whether the design still matches the requirement after it changes. Developers keep building against a diagram that was updated last week, or one that should have been. At release time, managers piece together "what was approved, on which build, against which design" by hand.

**What ChangeGuard does**

- **Design artifacts are evidence too (FR-36).** A linked Confluence page has a version number, and a repo design file has a commit, so ChangeGuard records them like requirement versions. A "design review" sign-off binds the requirement version *and* the design document version.
- **Design drift in both directions (FR-37).**
  - The requirement changes after design review: the design review is stale, and the design doc is listed in the impact set as "Update".
  - The design doc changes after development started or after QA: developer and QA evidence are marked "possibly stale" (amber), and the page diff (Confluence version compare) is linked.
- **Suggested design links (FR-38).** If an issue has no design doc, ChangeGuard searches Confluence by epic, component and summary keywords and suggests the likely pages. One click adds the link.
- **Release evidence pack (FR-39).** For a fix version, ChangeGuard generates a Confluence page, or a CSV, after confirmation. Each issue gets one row: the approved requirement version, the code baseline, test evidence, the design doc version and any open drift. This is the release sign-off record auditors ask for.
- **Release notes draft (FR-40).** Built from the requirement versions and the change reasons recorded in the release. A person edits the draft before publishing.
- **Deployment drift (FR-41).** CI tools (Jenkins, Bitbucket Pipelines, GitHub Actions) send build and deployment information to Jira. ChangeGuard compares the deployed commits with the approved code baselines and flags anything deployed that QA never approved: "Production build 2.4.1 contains 7a8b9c, which landed after QA sign-off on PAY-118."

### 2. Auto-connection of Jira with the codebase

**Problem.** Jira links code only when developers put the issue key in a branch, commit or PR, and many forget. Setting up the code integration needs a Jira admin, and teams often do not know whether it is working. Unlinked code is invisible to ChangeGuard and to everyone else.

**What ChangeGuard does**

- **Connection health check (FR-42).** On install and on the project page, ChangeGuard shows a "Code connection" card: connected or not, which hosts, the share of recent commits linked to issues, and a step-by-step guide when nothing is connected.
- **Link inference (FR-43).** For commits and PRs with no issue key, ChangeGuard suggests the likely issue with a confidence level. Signals:
  - the branch name follows a pattern;
  - the PR description mentions the issue;
  - the author had the issue In Progress at the time;
  - the files overlap with earlier PRs for the issue;
  - the commit message resembles the issue summary.

  A person confirms each suggestion. Confirmed links are stored by the app and added to the issue as remote links to the PR.
- **Component-to-code map (FR-44).** From linked PR history, ChangeGuard learns which repositories and paths each Jira component maps to. An issue with no linked code still gets "likely code area: `payment-service/src/payment/`" in its impact set.
- **Merge check (FR-45, Bitbucket).** A PR without an issue key gets a warning, or is blocked if the team turns that on. A PR that would make an approved issue's QA sign-off stale gets: "PAY-118 is QA-approved; merging this will need a retest." The Forge merge-check module and its options still need to be confirmed.

### 3. Jira's UI is hard to use

**Problem.** People already find Jira cluttered. History, links, the development panel and comments sit in different places, and answering "is this approval still valid?" takes many clicks. Another dense panel would make this worse, and a tool nobody opens protects nothing.

**What ChangeGuard does**

- **The answer at a glance, without opening anything (FR-46).** A compact status in the issue's context sidebar shows a lozenge, such as "ChangeGuard: QA sign-off stale", with one line of cause. The full panel is one click away.
- **Plain language (FR-48).** The UI never says "hash", "baseline" or "evidence". It says "the version QA approved", "the code QA tested" and "changed after sign-off". Every alert is one sentence that names who, what and when.
- **Role-aware default view (FR-47).** The panel opens on what each person needs:
  - QA: the retest plan;
  - product owner: what their edit changed;
  - developer: the Code tab;
  - release manager: the readiness view.

  Everyone can still see every tab.
- **Progressive disclosure.** The headline and timeline are always visible. Diffs, rules and history sit in tabs, and long lists collapse after five items.
- **One-click actions with confirmation**, with an undo where the action allows it (a dismissal or re-approval can be reverted, and the reversal is logged).
- **Boards and filters (FR-49).** ChangeGuard offers ready-made JQL ("Stale approvals", "Code changed after QA") to add as a board quick filter, so stale items show where teams already plan.
- **First-run tour and useful empty states.** For example: "No approvals yet. Move an issue to QA Approved or click Sign off."
- **Accessibility.** Colour is never the only signal (every red has a word and an icon), everything works by keyboard, and Atlassian design tokens give dark mode.
- **Talk instead of click.** Anyone who would rather not navigate can ask Rovo, and the answer contains the same links.

**How we prove it is friendly.** A usability test with 5 people who have never seen the app, using a task script:
- "Is PAY-102's QA approval still valid, and why?"
- "Create the retest tasks."
- "Is release 2.4 ready?"

Targets: each question answered in under 10 seconds, and 5 out of 5 people complete re-approval without help.

---

## Competitive landscape and differentiation

Marketplace research on Dec 17, 2026 identified approval apps that reset sign-offs after Jira field edits, traceability apps that flag suspect links, and code-host review approval resets. ChangeGuard connects the story version and the code tested at a Jira sign-off, then identifies the drift, risk and retest work. The reviewed public listings did not establish an equivalent combination.

| Alternative | What it does | Gap ChangeGuard fills |
| --- | --- | --- |
| Approval apps that go stale on field edits (Signoff, Approval Gate, Business Sign-off) | Record approvals on an issue; editing watched fields resets the approval or closes the transition again | Blind to code: a commit after QA leaves the approval valid. Any edit resets, typo fixes included. No impact list, retest plan or risk score |
| Lock-after-approval apps (Lock Fields After Approval) | Undo edits to approved fields | Blocks legitimate changes instead of managing them |
| Change-approval checks for JSM (Change Decision Evidence) | Read-only compare of fields against the last final approval | Service-management change requests, not software stories; no code, no actions |
| Traceability apps on the Marketplace (ArtUp Trace, Tracestitch, Requira, Requirement Drift Guard) | Suspect links when requirement text changes; versions and comparisons; coverage; one has a Rovo agent | Flag links, not sign-offs: they do not know who approved which version, or what code was tested |
| Dedicated ALM tools (Jama Connect, Polarion, codebeamer) | Suspect links between requirements, tests and designs | Separate tools with heavy process; most Jira teams do not run them, and they do not watch the code after sign-off. *(Not rechecked in this pass.)* |
| Code-host approval resets (Bitbucket Data Center auto-unapprove) | Withdraw PR approvals when new commits arrive | Code review only; invisible in Jira; does not touch QA or product sign-off |
| Test management (Xray, Zephyr) | Test coverage and runs per story | A pass is not invalidated when the story or its code changes later. *(Not rechecked in this pass.)* |
| Jira development panel | Lists linked commits, branches and PRs | Never says that a commit came after QA, or that it voids a sign-off |
| Jira history and automation rules | Raw changelog; a rule can comment when a field changes | No sense of what changed, no link to the tested code, alerts on every edit |
| Manual practice | QA rereads the story and checks the commit log before release | Slow, inconsistent, nothing to audit |

Checked Marketplace and Community listings on Dec 17, 2026. See `docs/submission/competitive-check.md` for search terms and linked listings. ALM and test-management rows rely on prior project knowledge. Review the Codegeist 2026 gallery when it is public.

**Differentiators to lead with in the pitch**

1. **A sign-off covers a requirement and code.** Drift on either side makes it stale.
2. **Echoes.** When a rule changes, ChangeGuard shows where the old rule still lives, across Jira and Confluence.
3. **Material vs cosmetic, per criterion and per path.** Typo fixes and test-only commits stay quiet; changed numbers, new exceptions and payment-code commits do not.
4. **Explainable, adaptive risk.** Every point has a named rule and a sentence, and teams tune it with one click.
5. **From finding to fix.** Nudges, retest tasks, test drafts, re-approval, dismissal with reason and an optional release gate close the loop inside Jira.
6. **Agent-ready.** The same checks are tools for Rovo and MCP clients, enriched by Teamwork Graph.

---

## Risks, assumptions and open questions

The largest platform risks are access to the preview features and to code events. The largest product risk is false alarms, which the classifier, path patterns, coalescing and rule feedback exist to control.

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Teamwork Graph or MCP not available to this app or site | Those two integrations and bonus entries are dropped | Check access first; nothing else depends on them |
| One Forge app cannot serve both Jira and Bitbucket events | No real-time Bitbucket code drift | Use the Jira development information sync for every host; or ship a small companion Bitbucket app |
| Jira development information not readable from Forge, or lacking file lists | Slower or coarser code drift | Treat every code event as material when files are unknown; Bitbucket API for files where available |
| Commits not linked by issue key | Code drift missed | Document the issue-key convention, and list "unlinked recent commits on the branch" as a hint in the Code tab |
| Too many alerts on harmless edits or commits | Users ignore the panel | Cosmetic/editorial classes, minor-path patterns, coalescing, severity-based notification, rule feedback, dismiss-with-reason |
| Missed semantic change with no number or keyword ("customers" → "verified customers") | Stale approval not flagged | Rule 6 similarity threshold; Rovo explains on request |
| Echo search misses or over-matches numbers | Wrong or missing echoes | Search both number forms, match whole tokens, cap results, and show the matched line |
| Acceptance criteria written as free prose | Items cannot be split | Fall back to a whole-field diff |
| Release gate blocks urgent work | Team frustration | Off by default; High and Critical only; override with a logged reason |
| Status names differ per team | Evidence not captured | Detection by name, configurable mapping, plus the manual sign-off button |
| Trigger delays or failures | Panel out of date | Panel recomputes on open if the stored hash or code cursor is behind |
| Description edited before tracking started | No baseline to compare | Tracking starts at creation; for older issues, v1 is the state when first seen |
| Marketplace review not finished by the deadline | None for the bonus | A review ticket link is accepted |
| Link inference suggests the wrong issue | Wrong code attributed to a story | Suggestions only, never automatic; confidence shown; one-click reject, which is remembered |
| Deployment information not sent by the team's CI, or not readable from Forge | No deployment drift | Feature hides itself and the health card explains how to connect CI |
| Design docs live outside Confluence and the repo (e.g. external tools) | Design drift missed | Remote links still listed; drift only for Confluence pages and repo files |
| The panel still feels heavy | Low adoption | Sidebar status first, role-aware defaults, usability test with 5 people before submission |

**Assumptions**

- Teams use Jira Cloud with company-managed or team-managed projects.
- Branches, commits or PRs carry the issue key, which is the standard Jira development convention.
- Tests are Jira issues (an issue type such as "Test", or linked with "is tested by"), not only rows in an external tool. Tests that mention "AC-n" get per-criterion precision.
- Evidence can be inferred from status transitions and PR events, or recorded with the button.

**Open questions**

- [ ] Where does the team's code live: Bitbucket Cloud, GitHub or GitLab?
- [ ] Can one Forge app receive both Jira and Bitbucket events, and what are the Bitbucket event names?
- [ ] Can a Forge app read Jira development information (commits, PRs, files) for an issue, and with which scope?
- [ ] Is this a solo build or a two-person team, and who owns which part?
- [ ] Which Jira site will the demo and the judges' install use, and is Rovo enabled on it?
- [ ] Can the app call the Teamwork Graph API on that site?
- [ ] What is the exact Forge module for exposing an MCP server?
- [ ] Are the Rovo `action` modules now named `rovo:action` / `rovo:skill`, as the hackathon page suggests?
- [ ] Can `jira:workflowValidator` call a Forge function and read app storage within its time limit?
- [ ] Does Jira's text search match numbers with grouping commas ("1,00,000"), or only the plain form?
- [ ] How does the team record approvals today: statuses, a custom field, or a test tool?
- [ ] Does the team's CI (Jenkins or other) already send build and deployment information to Jira?
- [ ] Where do design and UML documents live today: Confluence, the repo, or another tool?
- [ ] Which Forge module provides Bitbucket merge checks, and can it warn without blocking?
- [ ] Which parts of Jira's UI does the team find hardest today? Use the answer to set the usability test script.

---

