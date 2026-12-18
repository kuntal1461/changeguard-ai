# ChangeGuard AI — UX design

> Split from [the v3 master document](source/ChangeGuard-AI-PRD-and-architecture-v3.md) without changes. If the two disagree, update both. See also: [PRD](prd.md), [architecture](architecture.md). The usability work (FR-46 to FR-49) is in the PRD under "Jira's UI is hard to use".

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
- **Tabs** (implemented Dec 17): *Releases* (cards, table, history, overrides), *Code connection* and *Exports*; *Demo* added Dec 18.
- **Code connection** (FR-42, FR-43): connected or not (a webhook delivery in the last 7 days), each repository's last delivery and share of recent commits that name an issue, against the 90% target; link suggestions for commits and PRs without an issue key, each with a confidence lozenge, the issue, and "Why: branch name, message matches the summary"; "Confirm link" asks first ("ChangeGuard will add a link to 7a8b9cd … on PAY-118 as you"), "Not this issue" is remembered; setup steps for Bitbucket and GitHub with the webhook address ending `?token=<URL token>` (project admins only; the token value is never shown).
- **Exports**: the audit CSV, the **release sign-off pack** (one row per issue: approved story version, code QA tested, sign-offs, tests to rerun, design page version, what changed since; CSV to copy) and the **release notes draft** (issues with their story version and change reasons, then what to check before publishing), edited in a text area and copied out; nothing is posted.
- **Demo** (T-1602, FR-5; project admins only): "Try ChangeGuard with demo data". **Use demo data** asks first ("Add demo issues to this project?"), then shows progress ("n of N steps done") and, when ready, one line and an **Open** link per demo story (the limit story, the confirmation email story, the rounding story). Every demo issue carries the label `changeguard-demo`, and the tab says so. **Simulate a push** sends a sample commit for the rounding story, shown as repository `demo/payment-service` and marked `[simulated]`, then links to the story. A note explains when demo tests are linked with "relates to" and still count as tests (titles start with "Test:").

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

