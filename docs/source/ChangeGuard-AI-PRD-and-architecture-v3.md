# ChangeGuard AI — PRD & architecture (v3)

Dec 15, 2026

> **Revision note (v3).** ChangeGuard ships as a single release. There is no MVP and no "later" phase: every requirement in this document is in scope for that one release. v3 also adds **code-change tracking**: a sign-off now covers a specific requirement version *and* the specific code that was tested, so new commits after sign-off make it stale too. A new section, "Further problem areas analysed", covers design/UML document linking and release management, auto-connecting Jira with the codebase, and making the UI easy for teams who find Jira hard to use (FR-36 to FR-49, rules R16 and R17). Requirements are renumbered by area. Teamwork Graph and MCP are in scope; they are dropped only if the platform does not give the app access.

---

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

## User experience

All of ChangeGuard lives where people already work: the Jira issue, a Jira project page, Jira workflows and Rovo chat. There is no separate web app.

**1. Issue panel ("ChangeGuard" in the issue view)**

The top of the panel is a **two-lane timeline**:

- *Requirement lane*: versions v1 → v2 → v3.
- *Code lane*: commits and PR events (opened, updated, merged), placed by time.
- *Evidence markers* (Dev, PR, QA, PO, UAT) sit where the evidence was given, linked to the requirement version and code baseline they cover.
- When evidence is stale, everything after it on the lane that drifted is drawn red. The panel shows at a glance whether the story or the code moved.

Under the timeline, one of three headline states appears as a coloured section message:

- *Green, "Sign-offs current"* (was "Evidence current"; the UI never says "evidence"): each piece of evidence with role, person, date, requirement version and code baseline (for example "QA · v2 · PR #41 at a1b2c3").
- *Amber or red, "QA sign-off is stale"*, followed by the cause:
  - "requirement changed: v2 → v3" (with the editor's reason), or
  - "code changed: 2 commits after sign-off, touching `payment/LimitValidator.java`".

  It also shows the risk band and score.
- *Grey, "Not yet approved"*: tracking is on, versions and code are listed, and there is a "Sign off this version" button.

**Editor nudge.** The person who made a material requirement change sees a banner for that issue, such as "Your edit invalidated QA's sign-off on v2. Notify QA?", with a "Why did this change?" field. A developer whose commit made a sign-off stale sees "Your commit c4d5e6 landed after QA approved. Ask QA to retest?" when they open the issue.

Below the headline are six tabs:

| Tab | Shows |
| --- | --- |
| What changed | Requirement diff from the evidence version to now, per field and per AC item: removed text struck through, added text highlighted, changed numbers called out ("1,00,000 → 50,000"). A version picker compares any two versions. |
| Code | Commits and PR events since each piece of evidence, with author, time, message, files touched, whether each counts as material or minor, and high-risk paths flagged |
| Impact | Affected items grouped by kind (tests, sub-tasks, children, dependents, Confluence pages, code files), each with its suggested action and a link. Tests covering a changed AC item come first. |
| Echoes | Other issues and pages that still contain a removed value, with the matching line quoted |
| Risk | Score, band, and every rule that fired with its points and reason. Each rule has a "Not relevant here" button. |
| History | Versions, code baselines, evidence, change reasons, dismissals and remediations in time order |

**Actions in the panel** (each asks for confirmation before it writes to Jira):

- *Create retest tasks*: one Task per affected test, linked to the story with "relates to".
- *Request re-approval*: a comment that mentions the stale approvers and includes the drift summary and the editor's reason.
- *Re-approve current state*: records new evidence on the current requirement version and code baseline.
- *Mark as non-material*: requires a reason, keeps the evidence valid, and writes the decision to the history.
- *Draft test updates*: asks the Rovo agent for Given/When/Then drafts for the changed AC items.

**2. Project page ("ChangeGuard" in the project sidebar)**

- **Release readiness**: one card per unreleased fix version, with counts by band, by drift type (requirement or code) and by stale role, e.g. "Release 2.4: 3 stale approvals (2 requirement, 1 code), 2 Critical".
- **Stale evidence table**: key, summary, stale roles, drift type, risk score and band, last change, the editor's reason and assignee. Filters by version, band, role and drift type, and each row opens the issue.
- **Audit export**: a CSV for a fix version.

**3. Workflow release gate (opt-in)**

When a project switches it on, moving an issue to the chosen status (e.g. "Ready for Release") with High or Critical stale evidence is blocked with a message such as: "ChangeGuard: QA sign-off covers v2 at a1b2c3, but the requirement is now v3 and 2 commits have landed since. Re-approve or dismiss first." Project admins can allow an override with a reason, which is logged.

**4. Rovo agent ("ChangeGuard" in Rovo chat)**

Conversation starters:

- "Which approved stories in PAY changed after sign-off, in the requirement or the code?"
- "Is release 2.4 ready? What is still stale?"
- "What changed in PAY-102 since QA approved it, and where does the old limit still appear?"
- "Which commits landed on PAY-118 after QA signed off?"
- "Draft updated test cases for PAY-102."
- "Create the retest tasks for PAY-102." (Rovo asks the user to confirm, because the action writes data.)

**Remediation flow, end to end (requirement drift).** A product owner edits the story and sees the nudge at once, so they record "Compliance asked for a lower cap" and notify QA. The panel turns red: the requirement lane shows QA's marker on v2 and a red run to v3. QA reads the diff, the two echoes and the code files that implemented the old rule. QA asks Rovo for a premium-customer test case and creates retest tasks. After retesting, QA clicks "Re-approve current state", and the panel turns green.

**Remediation flow, end to end (implementation drift).** After QA approves PAY-118, a developer pushes "Refactor limit rounding" to the PAY-118 branch and merges it. Within a minute the code lane turns red after QA's marker. The panel names the commit and the two payment files it touched. The developer sees the nudge, QA retests the build, and QA re-approves it on the new code baseline.

**Notification policy**

| Band | Panel | JQL flag | Comment mentioning approvers | Release gate (if on) |
| --- | --- | --- | --- | --- |
| Low | Yes | No | No | No |
| Medium | Yes | Yes | No | No |
| High | Yes | Yes | Yes | Blocks |
| Critical | Yes | Yes | Yes | Blocks |

---

## Design decisions

Fifteen design decisions turn ChangeGuard from a change alert into a complete product. All of them ship in the single release.

**How the product works**

1. **A sign-off covers a requirement *and* code (FR-9, FR-12).** Evidence stores both the requirement version and the code baseline. Drift on either side makes it stale, so the core idea works in both directions.
2. **Evidence at every stage (FR-6 to FR-8).** Development start, PR, QA, PO and UAT each bind to what they relied on, so the panel can say "changed after development started" or "code changed after QA".
3. **Code metadata, not code reading.** Only commits, PRs, file paths and times are used, never a review of the code itself. Minor-path patterns keep test-only and docs-only commits quiet, and high-risk-path patterns raise the score for sensitive code.
4. **Traceability per acceptance criterion (FR-4).** AC items keep stable ids. A test that names "AC-2" covers only that item, so the retest plan becomes precise instead of "retest everything".
5. **Echo search (FR-14).** When a number or rule is removed, ChangeGuard finds where the old value still lives in Jira and Confluence. Both number forms are searched ("1,00,000" and "100000").
6. **Editor and committer nudges (FR-18).** Whoever caused the drift learns at once what they invalidated. Editors record why, and the reason travels with the re-approval request.
7. **Works with no setup (FR-5).** Statuses and the acceptance criteria field are found by name, and demo data is one click away.

**How it looks and reads**

8. **Two-lane timeline as the panel's main visual (FR-17).** The requirement and the code shown side by side, with the stale run drawn red. It is the hero image for the video and the Marketplace listing.
9. **Rovo drafts tests (FR-24).** Gives the agent a generative step that a person confirms.
10. **Release readiness by drift type (FR-20).** Answers the release manager's question: is this release really approved, and if not, did the requirement or the code move?

**Keeping alerts trustworthy**

11. **Coalesce rapid edits (FR-3).** One editing session gives one version and one alert.
12. **Rule feedback (FR-29).** "Not relevant here" tunes weights per project, and each adjustment is logged.
13. **Notify by severity (FR-21).** Only High and Critical interrupt people.

**Governance**

14. **Opt-in release gate (FR-25).** Turns advice into a control for teams that want one, with an override that needs a reason.
15. **Hierarchy propagation, version compare, audit export (FR-16, FR-19, FR-27).** Covers epics, audit questions and regulated teams. This also gives the pitch an angle for the Specialized Industries category.

| # | Decision | Effort | Main judging criteria it helps |
| --- | --- | --- | --- |
| 1 | Requirement and code baseline | M | Innovation, Technical |
| 2 | Evidence at every stage | S | Innovation |
| 3 | Metadata-only code tracking | M | Technical, Impact |
| 4 | Per-criterion traceability | M | Innovation, Technical |
| 5 | Echo search | S–M | Innovation, Impact |
| 6 | Editor and committer nudges | S | Design, Impact |
| 7 | Works with no setup | S | Design |
| 8 | Two-lane timeline | M | Design, Presentation |
| 9 | Rovo drafts tests | S | Innovation (Rovo bonus) |
| 10 | Readiness by drift type | S | Impact |
| 11 | Coalesce edits | S | Design |
| 12 | Rule feedback | S | Design |
| 13 | Notify by severity | S | Design |
| 14 | Release gate | M | Impact, Technical |
| 15 | Propagation, compare, export | M | Impact (regulated teams) |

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

> **Difference (2026-12-18):** the merge check is a separate companion Forge app (`companion/bitbucket/`, `bitbucket:mergeCheck`) with two checks: issue key (can be Required, so it blocks) and QA retest (Not required, so it warns). The QA check asks the Jira app's `merge-qa-check` web trigger with a shared Bearer token and gets back only `retest`, `no-retest` or `unknown` per issue key. Issues with a security level, missing issues and issues without QA sign-off all answer `unknown`, which shows as "Could not verify QA approval", not as a pass. The warning text is "PAY-118 has QA approval needing a retest before merge." See docs/architecture.md, "Merge check (FR-45, T-1304)".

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

## System architecture

ChangeGuard is a single Forge app with no external servers. Every entry point calls one shared change engine, so the triggers, the panel, the project page, the release gate, Rovo and MCP always give the same answer.

```mermaid
flowchart TB
  subgraph S[Where people work]
    P[Jira issue panel]
    PP[Jira project page]
    W[Jira workflow transition]
    R[Rovo chat]
    M[MCP clients]
  end
  subgraph A[ChangeGuard Forge app]
    UI[UI resolvers]
    V[Release gate validator]
    RA[Rovo actions]
    MT[MCP tools]
    T[Issue trigger: created, updated]
    CT[Code trigger: Bitbucket push and PR events]
    SC[Scheduled code sync: Jira development information]
    subgraph E[Change engine: deterministic rules, no LLM]
      direction LR
      E1[Coalesce edits] --> E2[Normalise, split AC items] --> E3[Diff and classify requirement and code] --> E4[Bind evidence and baselines] --> E5[Impact set and echoes] --> E6[Score risk rules]
    end
    REM[Remediation: tasks, comments]
    ST[(Forge storage + JQL issue property)]
  end
  subgraph PL[Atlassian platform and code hosts]
    JE[Jira events]
    JR[Jira REST + JQL search]
    DI[Jira development and deployment information]
    BB[Bitbucket Cloud events and API]
    CF[Confluence pages + CQL search]
    TWG[Teamwork Graph]
  end
  P --> UI
  PP --> UI
  W --> V
  R --> RA
  M --> MT
  UI --> E
  RA --> E
  MT --> E
  V -->|reads stored state| ST
  JE --> T --> E
  BB --> CT --> E
  DI --> SC --> E
  JR -->|issues, links, echoes| E
  CF -->|pages, echoes| E
  TWG -->|owners, teams| E
  E --> ST
  E --> REM
  REM -->|writes after user confirms| JR
```

There are three ways in for changes: the issue trigger for requirement edits, Bitbucket events for code on Bitbucket Cloud, and a scheduled sync of Jira's development information for GitHub and GitLab. The engine reads Jira, Confluence and Teamwork Graph and keeps its results in Forge storage. It changes Jira only through remediation actions a user has confirmed. The release gate reads stored state only, so it stays fast inside a transition.

**Forge modules**

| Module | Purpose |
| --- | --- |
| `trigger` on `avi:jira:created:issue` and `avi:jira:updated:issue` | Capture requirement versions and status-based evidence |
| `trigger` on Bitbucket push and pull request events | Capture code activity for issues whose key appears in the branch, commit or PR (confirm event names, and whether one app can serve Jira and Bitbucket) |
| `scheduledTrigger` | Sync code activity from Jira development information for GitHub and GitLab, and refresh panels when needed (confirm API access from Forge) |
| `jira:issuePanel` (UI Kit) | The ChangeGuard panel, timeline and nudges in each issue |
| `jira:issueContext` (UI Kit) | Status at a glance in the issue sidebar (FR-46) |
| Bitbucket merge check module (name to confirm) | Issue-key and stale-approval warnings on PRs (FR-45) |
| `jira:projectPage` (UI Kit) | Release readiness and stale evidence across a project |
| `jira:workflowValidator` | Opt-in release gate (confirm that it can call a Forge function) |
| `rovo:agent` | The ChangeGuard agent and its prompt |
| Rovo `action` × 8 | The shared operations, callable by this agent and others |
| MCP server module (name to confirm) | The same operations as MCP tools |
| `jira:entityProperty` | Indexes the `changeguard` issue property for JQL |
| `function` | Resolver, trigger, code sync, validator and action handlers |

**Code layout**

```
changeguard/
  manifest.yml
  src/
    engine/      coalesce.ts, normalise.ts, ac-items.ts, diff.ts, classify.ts,
                 code-drift.ts, evidence.ts, impact.ts, echoes.ts, risk.ts   (pure, unit-tested)
    jira/        client.ts (asUser / asApp), adf.ts, links.ts, search.ts, dev-info.ts, remediation.ts
    code/        bitbucket.ts, link-matcher.ts (issue key in branch / commit / PR), paths.ts
    confluence/  cql.ts
    twg/         graph.ts
    store/       records.ts, config.ts (Forge storage)
    handlers/    issue-trigger.ts, code-trigger.ts, code-sync.ts, resolver.ts,
                 validator.ts, rovo-actions.ts, mcp.ts
    frontend/    issue-panel.tsx, timeline.tsx, project-page.tsx (UI Kit)
  test/          engine tests (Vitest)
  scripts/       seed-demo.ts
```

**Stack:** TypeScript on the Forge Node.js runtime, UI Kit (`@forge/react`) with Atlassian design components, Forge storage, and Vitest for the engine. No Spring Boot, database or external AI key.

---

## Data model and storage

All state lives in Forge storage (key-value store) inside the customer's site, with one record per tracked issue. A small summary is copied to a Jira issue property for search.

**Keys**

| Key pattern | Holds | Written by |
| --- | --- | --- |
| `issue:{projectKey}:{issueId}` | The issue's ChangeGuard record (below) | Triggers, code sync, panel actions, agent actions |
| `config:{projectKey}` | Status-to-evidence mapping, acceptance criteria field id, rule weights and feedback, minor and high-risk path patterns, release gate settings | First-run detection, settings, rule feedback |
| `config:global` | Site-wide first-run state: the acceptance criteria field found by name, tracked project keys, when detection last ran. A project's own AC field (settings) wins over the one found on the site | First-run detection |
| `codesync:cursor` | Last sync time per project for development information | Scheduled code sync |

**Issue record**

```json
{
  "issueKey": "PAY-102",
  "versions": [
    { "v": 3, "hash": "9f2c…", "capturedAt": "2026-12-15T10:42:00Z",
      "by": "accountId", "reason": "Compliance asked for a lower cap", "coalescedSaves": 3,
      "fields": { "summary": "…", "description": "…" },
      "acItems": [ { "id": "AC-1", "text": "…" }, { "id": "AC-2", "text": "…" } ],
      "diffFromPrevious": [ { "field": "description", "class": "material",
        "numbers": ["100000 → 50000"], "conditions": ["+exempt"] } ] }
  ],
  "code": {
    "source": "bitbucket",
    "prs": [ { "id": 41, "title": "PAY-102 transaction limit", "state": "OPEN",
               "headSha": "a1b2c3", "files": ["src/payment/LimitValidator.java", "web/checkout/limit.ts"] } ],
    "events": [ { "at": "2026-12-13T15:20:00Z", "type": "push", "sha": "a1b2c3",
                  "author": "accountId", "files": ["src/payment/LimitValidator.java"],
                  "class": "material", "highRisk": true } ],
    "lastSyncedAt": "2026-12-15T10:43:10Z"
  },
  "evidence": [
    { "id": "e1", "kind": "dev-start", "by": "accountId", "at": "2026-12-12T09:10:00Z",
      "version": 1, "codeBaseline": { "shas": [], "prs": [] },
      "source": "status:In Progress", "state": "superseded" },
    { "id": "e2", "kind": "qa", "by": "accountId", "at": "2026-12-14T16:05:00Z",
      "version": 2, "codeBaseline": { "shas": ["a1b2c3"], "prs": [ { "id": 41, "headSha": "a1b2c3" } ] },
      "source": "status:QA Approved", "state": "stale",
      "staleCause": "requirement", "staleSince": { "version": 3 } }
  ],
  "assessment": { "version": 3, "score": 94, "band": "Critical", "drift": ["requirement"],
    "rules": [ { "id": "R1", "points": 25, "reason": "QA approval on v2 predates this change" } ],
    "impact": [ { "kind": "test", "key": "PAY-110", "covers": ["AC-1"], "action": "Retest" },
                { "kind": "file", "path": "src/payment/LimitValidator.java", "pr": 41, "action": "Review" } ],
    "echoes": [ { "kind": "issue", "key": "PAY-130", "value": "1,00,000", "line": "…" },
                { "kind": "page", "title": "Payment limits spec", "value": "1,00,000" } ] },
  "audit": [ { "at": "…", "type": "version", "detail": "v3 recorded (3 saves merged)" } ]
}
```

**Limits we hold ourselves to:** last 20 versions, last 50 code events, last 50 audit events and at most 10 echoes per issue. Field text is stored in full only for the latest version and each version with evidence, and file lists are capped at 100 paths per PR. This keeps every record well below the store's per-value size limit (check the current figure in the Forge storage docs).

**Issue property `changeguard`** holds `{ stale: true, risk: 94, band: "Critical", staleRoles: ["QA"], drift: ["requirement"] }`. A `jira:entityProperty` module indexes it, so JQL works without extra UI: `changeguardStale = "true" AND fixVersion = 2.4`, or `changeguardDrift = "code"`.

**Data residency:** nothing leaves Atlassian's platform. Code is read as metadata only (commit ids, messages, file paths, times). The app holds no personal data beyond Atlassian account ids and the change reasons users type.

---

## Change detection and risk engine

The engine is deterministic code, not an LLM: the same change always gives the same class, score and reasons. That makes it free to run on every edit and push, testable with unit tests, and easy for an auditor to trust. Rovo adds natural-language explanation and test drafts on top, when asked.

### Requirement side

**Step 1: coalesce.** If the previous version was written by the same editor less than 10 minutes ago and has no evidence bound to it, the new snapshot replaces it instead of creating a new version. The diff is always computed against the last version that has evidence.

> **Difference (2026-12-16):** the build adds a "Step 0" that reads the Jira changelog in order before coalescing, so late triggers cannot merge an after-approval edit into the approved version. See docs/architecture.md, Step 0.

> **Difference (2026-12-18):** Step 0 now pages back through the changelog to the stored mark (at most 5 pages of 100, with an audit note and no merge if the cap is hit); a version's time is the Jira time of the edit, not the run time; a status change at or after the latest version closes the merge window across runs; a late sign-off takes the code as of its own time. See docs/architecture.md, Step 0.

**Step 2: normalise.** Description and acceptance criteria arrive as Atlassian Document Format and are flattened to plain text, one line per paragraph or list item. Acceptance criteria are split into items: one per list item, or one per Given/When/Then block. Each new item is matched to the most similar old item (60% similarity or more keeps the id), and unmatched items get new ids. Multi-value fields become sorted lists.

**Step 3: diff.** A line-level diff per field and per AC item, then a word-level diff inside changed lines.

**Step 4: classify each changed field or AC item.**

1. Equal after lower-casing and removing whitespace and punctuation → *cosmetic*.
2. The set of numbers differs (handles ₹1,00,000 and 100,000, %, currency and units) → *material*.
3. A condition word was added or removed (if, unless, except, exempt, only, not, at least, at most, maximum, minimum, within) → *material*.
4. Obligation strength changed (may / should ↔ must / shall) → *material*.
5. An AC item was added or removed, or components / fix versions changed → *material*.
6. Otherwise, word similarity of 90% or more → *editorial*; below 90% → *material*.

Priority and label changes are recorded but never make evidence stale.

**Step 5: find echoes.** For each removed number or condition phrase, search issues in the same project (JQL `text ~`, in both grouped and ungrouped number forms) and linked or same-space Confluence pages (CQL). Matches on the issue itself are excluded, and the list is capped at 10.

### Code side

**Step 6: link.** A commit, branch or PR belongs to the issue when the issue key appears in the branch name, commit message or PR title. This is the convention Jira's development integration already uses.

**Step 7: classify each code event after a piece of evidence.**

1. All files touched match the minor-path patterns (defaults: `test/`, `tests/`, `__tests__/`, `*.test.*`, `*.spec.*`, `docs/`, `*.md`, CI configuration files) → *minor*. It is recorded, but evidence stays valid.
2. Otherwise → *material*, which makes QA, product and UAT evidence taken before it stale.
3. Any touched file matching the high-risk patterns (none by default; for example `src/payment/**` or `db/migrations/**`) is flagged for R14.

A merge of a PR whose head commit equals the code baseline that QA approved is *not* drift: QA tested exactly that code.

**Step 8: implementation built against an older requirement.** If a PR linked to the issue was merged while the requirement was at version N, and the requirement is now material-changed beyond N, the files of that PR join the impact set as "Review", and R15 fires.

### Scoring

**Step 9: score.** The score is the sum of the points of every rule that fired, multiplied by each rule's project weight (default 1.0, lowered in steps of 0.25 by "Not relevant here" feedback) and capped at 100. If the only requirement change is editorial and there is no material code change, the score is capped at 20.

| Rule | Fires when | Points |
| --- | --- | --- |
| R1 | A QA approval is now stale (either cause) | 25 |
| R2 | A Product approval is now stale | 20 |
| R3 | A Tech or UAT approval is now stale | 15 |
| R4 | A number in the requirement changed | 20 |
| R5 | A condition or exception was added or removed | 15 |
| R6 | Acceptance criteria changed | 15 |
| R7 | Linked test issues exist (only tests covering changed AC items, when tests reference AC ids) | 3 each, max 12 |
| R8 | Status is late-stage (In QA, QA Approved, Ready for Release, Done) | 10 |
| R9 | Fix version is an unreleased version | 5 |
| R10 | Requirement text grew by more than 30% (scope growth) | 10 |
| R11 | A removed value still appears elsewhere (echoes) | 5 each, max 10 |
| R12 | Development had started on an earlier requirement version | 0 (informs the developer; does not change the score) |
| R13 | Material code change after QA, product or UAT evidence | 20 |
| R14 | That code change touches a high-risk path | 10 |
| R15 | Merged implementation was built against an older requirement version | 15 |
| R16 | A linked design document changed after development or QA evidence, or the requirement changed after design review | 10 |
| R17 | Deployed code includes commits not covered by QA evidence (deployment drift) | 20 |

These are starting weights for the pilot, and each project can tune them.

**Worked example A: requirement drift on PAY-102, "Implement payment transaction limit"**

- Version 1: development started ("In Progress").
- Version 2: QA approved through the "QA Approved" transition, at code baseline PR #41 (open) with head commit a1b2c3. Text: "Maximum transaction amount is ₹1,00,000."
- Version 3: the product owner edited it the next day in three quick saves (merged into one version), with the reason "Compliance asked for a lower cap". Text: "Maximum transaction amount is ₹50,000. Premium customers are exempt."
- The description is classed *material*: a number changed and a condition was added. There has been no code activity since QA, so there is no implementation drift. PR #41 is still open, so R15 does not fire, but its files join the impact set for review.

| Rule fired | Reason shown to the user | Points |
| --- | --- | --- |
| R1 | QA approval by the QA lead covers v2; v3 changed the requirement | 25 |
| R4 | Transaction limit changed from 1,00,000 to 50,000 | 20 |
| R5 | New exception added: premium customers are exempt | 15 |
| R7 | 3 linked tests (PAY-110, PAY-111, PAY-112) | 9 |
| R8 | Issue is in QA Approved | 10 |
| R9 | Fix version 2.4 is unreleased | 5 |
| R11 | "1,00,000" still appears in PAY-130 and the Payment limits spec | 10 |
| R12 | Development started on v1; the developer is notified | 0 |
| **Total** | **Critical** | **94** |

Impact set:
- 3 tests to retest
- 1 sub-task (backend validation) to review
- 1 dependent story (checkout UI limit message) to check
- 1 Confluence page (Payment limits spec) to update
- 2 code files from PR #41 to review: `src/payment/LimitValidator.java` and `web/checkout/limit.ts`

Echoes: PAY-130 and the Payment limits spec.

**Worked example B: implementation drift on PAY-118, "Round limit checks to two decimals"**

- QA approved v1 at code baseline PR #57, head commit d4e5f6. The requirement has not changed since.
- Afterwards a developer pushed commit 7a8b9c ("Refactor limit rounding"), touching `src/payment/Rounding.java` and `src/payment/LimitValidator.java`, and merged PR #57.
- This is a material code change (non-test files), and `src/payment/**` is a high-risk path in this project.

| Rule fired | Reason shown to the user | Points |
| --- | --- | --- |
| R1 | QA approval covers code d4e5f6; commit 7a8b9c landed after it | 25 |
| R13 | Material code change after QA sign-off (2 files) | 20 |
| R14 | Touches high-risk path `src/payment/` | 10 |
| R7 | 2 linked tests (PAY-119, PAY-120) | 6 |
| R8 | Issue is in QA Approved | 10 |
| R9 | Fix version 2.4 is unreleased | 5 |
| **Total** | **High** | **76** |

Recommended actions: retest PAY-119 and PAY-120 on the build that contains 7a8b9c, then re-approve on the new code baseline.

---

## Integrations

Every integration is a thin adapter over the same eight operations, so each surface costs an adapter, not a new feature.

**The eight shared operations**

| Operation | Input | Returns | Writes? |
| --- | --- | --- | --- |
| `getChangeImpact` | issue key | Stale evidence with cause, diff summary, code activity, impact set, score and rules | No |
| `listStaleApprovals` | project key, optional fix version, band and drift type | Issues with stale evidence, sorted by score, plus release readiness | No |
| `getRequirementHistory` | issue key | Versions with diffs, reasons and the evidence bound to each | No |
| `getCodeActivity` | issue key | Linked PRs and commits, each code baseline, and which events were material or minor | No |
| `getRetestPlan` | issue key | Ordered list of tests and checks, narrowed to changed AC items, with reasons | No |
| `findEchoes` | issue key | Issues and pages that still contain removed values | No |
| `draftTestUpdates` | issue key | Given/When/Then drafts for changed AC items (the Rovo agent writes the text from the diff) | No |
| `createRemediationTasks` | issue key | Keys of the created retest tasks and the re-approval comment | Yes |

**Rovo agent (bonus: Best Agents)**

- One `rovo:agent` module, "ChangeGuard", with a prompt that explains version-bound evidence and both kinds of drift, and tells the agent to cite issue keys, commit ids and rule ids.
- Each operation is a Rovo action backed by a Forge function. Read operations use the GET verb. `createRemediationTasks` uses CREATE, so Rovo asks the user to confirm.
- Because the actions are reusable modules, other Rovo agents can call them as tools.

**MCP server (bonus: Best app with Atlassian MCP)**

- Exposes the eight operations as MCP tools (`analyze_change_impact`, `list_stale_approvals`, `get_requirement_history`, `get_code_activity`, `get_retest_plan`, `find_echoes`, `draft_test_updates`, `create_remediation_tasks`).
- An IDE agent can then check a ticket before a developer starts coding, or warn before they push to an approved story.
- Depends on confirming the Forge module for exposing an MCP server.

**Teamwork Graph (bonus: Best TWG integration)**

- Consume: owners, teams and related work for impact items and echoes, so the panel can say "notify the Checkout team (owner of PAY-130)".
- Write: publish ChangeGuard findings into the graph, so other tools can see that an approval is stale.
- Depends on the app being able to call the Teamwork Graph API on the site.

**Code hosts**

- *Bitbucket Cloud*: Forge events for pushes and pull requests give near-real-time code drift detection, and the Bitbucket API supplies file lists.
- *GitHub and GitLab*: commits, branches and PRs reach Jira through Jira's development integration. A scheduled trigger reads that information for tracked issues. File lists depend on what that data includes; where files are missing, every code event counts as material.

**Marketplace (bonus: Best Marketplace published app)**

- A free listing submitted for review. The review ticket link is enough for the bonus.
- Needs: a Marketplace vendor account, listing copy and screenshots (the two-lane timeline makes the hero image), a privacy policy, a support contact, and the data-security answers. The app runs only on Forge and reads code as metadata only, so those answers are short.

---

## Security, permissions and platform constraints

The app asks for the smallest set of scopes that covers reading issues and development information, searching, reading code metadata, and writing tasks, comments and issue properties. It never shows a user data they cannot already see.

**Scopes (to confirm with `forge lint`)**

| Scope | Why |
| --- | --- |
| `read:jira-work` | Read issues, links, remote links, changelogs and development information; JQL echo search |
| `write:jira-work` | Create retest tasks, issue links, comments, issue properties |
| `read:jira-user` | Show approver and committer names |
| `read:confluence-content.summary` or the current equivalent | CQL echo search and linked page titles |
| Bitbucket repository and pull request read scopes | Code events and file lists (Bitbucket Cloud only) |
| `storage:app` | Store versions, code baselines, evidence and assessments |
| Rovo, Teamwork Graph, MCP and workflow validator scopes | As those modules require |

**Who the app acts as**

- *Background triggers and scheduled code sync*: act as the app, because no user is present. They store snapshots and compute assessments, but never show data to anyone.
- *Release gate validator*: runs during the transition and reads only stored state for that issue.
- *Issue panel, project page, Rovo actions, MCP tools*: read, search and write as the signed-in user. A user who cannot see PAY-110, a Confluence page or a repository will not see it in an impact set, echo list or code tab, and tasks they create are created in their name.
- *Evidence, reasons and dismissals* record the acting user's Atlassian account id, so the audit trail cannot be faked through the UI.

**Loop and abuse protection**

- Triggers ignore events caused by the app itself.
- Writes to the issue property do not change tracked fields, so they never create a new version.
- Remediation actions are idempotent per version and code baseline: clicking "Create retest tasks" twice does not create duplicates.
- Echo search runs once per version, and code sync uses a cursor, so neither repeats work on every panel open.

**Forge platform constraints that shape the design**

- Functions have a run-time limit, so each trigger handles one issue or one code event and stays short. Echo search and code sync run as separate, cached steps, and the project page and validator read stored records instead of recomputing.
- Storage values have a size limit, which is why history, code events and echoes are capped.
- Forge LLM is not used, because Rovo covers the language tasks.
- "Runs on Atlassian" eligibility: no external egress keeps the Marketplace security review simple.

> **Difference (2026-12-17, noted 2026-12-18):** "Runs on Atlassian" is **given up**. The build declares one egress host, `api.bitbucket.org`, to read the files each Bitbucket commit changed (read-only repository token, ADR-0002 amendment 2). The scopes are `read:jira-work`, `write:jira-work` and `storage:app` only: no `read:jira-user`, no Confluence, no Bitbucket or Teamwork Graph scopes. See docs/architecture.md, "Forge platform constraints", and docs/submission/scopes.md.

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

## Codegeist fit and submission

Each of the five judging criteria (20% each) maps to something a judge can see in the installed app or the video.

| Criterion | What the judges are told to look for | What ChangeGuard shows |
| --- | --- | --- |
| Technological implementation | Real, non-trivial, not one hardcoded path | Issue and code triggers, coalescing, AC-item diffing, requirement and code classifiers, echo search and a rules engine with unit tests; works on any issue the judge edits, with no setup |
| Design | A complete product, not a proof of concept | Two-lane timeline, nudges, panel tabs, release readiness, release gate, agent and remediation built with Atlassian components, plus a closed loop from change to re-approval |
| Potential impact | A specific problem for a real audience | Requirement and code changes that slip past sign-off, shown with the payments examples; audit export for regulated teams |
| Innovation | Novel and different from existing tools | Sign-offs bound to requirement and code, echo detection, and per-criterion and per-path classification, rather than generic link flags |
| Presentation | Clear end-to-end video and pitch | The 5-minute script below |

**Demo video script (under 5 minutes)**

1. 0:00–0:25 — The problem: QA approved on Friday. On Monday the limit changed in the story and a "small refactor" landed in the code. Jira still says approved.
2. 0:25–0:45 — Install on a clean site with no setup. PAY-102's two-lane timeline shows Dev on v1 and QA on v2 at PR #41, all green.
3. 0:45–1:25 — Requirement drift: the product owner changes the limit and adds the premium exemption. The nudge appears, they record "Compliance asked for a lower cap" and notify QA.
4. 1:25–2:15 — QA's view: the red requirement lane, the diff with the number called out, impact including the two code files, two echoes, and a score of 94 with each rule.
5. 2:15–2:50 — Implementation drift: on PAY-118 a developer pushes "Refactor limit rounding" to payment code. Within a minute the code lane turns red, the panel names the commit, and the score is 76.
6. 2:50–3:05 — Contrast: a typo fix and a test-only commit; both stay green.
7. 3:05–3:45 — Remediation: Rovo drafts the premium-customer test, retest tasks are created, QA re-approves, and the timeline turns green with the reason in the history.
8. 3:45–4:25 — Release manager: release 2.4 readiness by drift type; the release gate blocks a stale story; Rovo answers "Is release 2.4 ready?"; an MCP client asks the same question; Teamwork Graph names the owning team.
9. 4:25–4:50 — Audit export and the Marketplace listing.
10. 4:50–5:00 — Close: "Never let an outdated approval become a production defect."

**Submission checklist**

- [ ] Installation link (Forge distribution) tested on a second, clean site, with no setup needed
- [ ] Judge instructions: install, click "Use demo data" or run the seed script, which issue to edit and which branch to push to
- [ ] Demo video uploaded to YouTube, public, under 5 minutes
- [ ] Category: Apps for Software Teams
- [ ] Bonus entries with evidence: Rovo agent (manifest excerpt), MCP (tool list and client demo), Teamwork Graph (query and result), Marketplace (listing or review ticket link)
- [ ] Explanation of how the app uses Forge, Jira, Confluence, Bitbucket or Jira development information, Rovo, MCP and Teamwork Graph
- [ ] Devpost form complete before Dec 22, 2026, 3:00pm EST


> **Difference (2026-12-17):** the issue panel hides linked issues the viewing user cannot open (one bulk Jira call as the user; linked Confluence pages are not filtered yet). See docs/architecture.md, security section.

> **Difference (2026-12-17):** the build adds a project settings page (`jira:projectSettingsPage`, project admins only, checked on the server), a sidebar glance that only reads the stored record, panel actions (sign off, save a change reason, notify approvers with one Jira comment per version and code, stored under `notified:{issueId}`). See docs/architecture.md.

> **Difference (2026-12-17):** hierarchy propagation (FR-16) runs only on the issue trigger path, finds children with `parent = KEY` (fallback "Epic Link"), changes only the children's stored records (no Jira write, no re-score) and is idempotent per epic version. The release manager's role-aware view (FR-47) opens on Risk with a button to the project page, because a panel cannot show the readiness view itself; the role is inferred from the viewer's own activity on the issue, and a picked view and the tour state are stored per user in `prefs:{accountId}`. If Rovo chat cannot open, "Draft test updates" shows the request to paste. See docs/architecture.md, "Hierarchy propagation" and "Panel view and usability".

> **Difference (2026-12-18):** changes since the last mirror, all described in docs/architecture.md and docs/design.md:
> - **Storage keys added** (Data model): `echoscan:{issueId}` (echo search once per version), `code:repos` (code connection health), `code:unlinked` (commits and PRs without an issue key), `code:links:{projectKey}` (confirmed and rejected link suggestions), `code:areas:{projectKey}` (component-to-code map), `demo:{projectKey}` (in-app demo progress, so "Use demo data" is idempotent and resumable). `codesync:cursor` is not used: code arrives by webhook (ADR-0002).
> - **Project page** has three tabs (design.md): Releases (readiness, stale table, history, overrides), Code connection (repository health, setup steps with the webhook address, link suggestions with confirm/reject; FR-42, FR-43) and Exports (CSV audit export, release sign-off pack, release notes draft; FR-39, FR-40); plus a fourth, **Demo** (T-1602, project admins only): "Use demo data" builds worked examples A and B in the current project as the user, and "Simulate a push" feeds a marked sample commit (`demo/payment-service`, `[simulated]`) through the same operation as the code webhook, so judges see code drift without a repository. The demo creates no fix version, custom statuses or Confluence page.
> - **Likely code areas** (FR-44): an issue with no linked code gets the folders most often changed for its components, shown as their own group in the Impact tab.
> - **Tests** (Assumptions): a linked issue also counts as a test when its title starts with "Test:" or "[Test]", for sites with no "Test" issue type or test link type.
> - **Echoes** search Jira issues only (same project, every number form); the Confluence half is built but off until a Confluence search scope is approved. Design-document tracking (FR-36 to FR-38) and Teamwork Graph are not built.
> - **Runs on Atlassian** is given up (see the note under "Forge platform constraints").
> - **Code linking** (Dec 19): the push that creates a branch links only commits whose message names an issue (Bitbucket lists parent-branch commits on that push); a PR event without files takes the files of the push of the same commit.
> - **Likely code areas** (Dec 19): shown even when no risk rule fired, and refreshed when the panel opens.
