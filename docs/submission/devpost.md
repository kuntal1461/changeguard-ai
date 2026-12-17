# T-1705 Devpost submission text (draft)

Paste section by section into the Devpost form. Fill every `<placeholder>`. Before submitting, check each feature claim against `docs/features.md`: anything still `[ ]` must be removed or marked "planned". Status below is as of Dec 17, 2026.

**Deadline:** Tue Dec 22, 2026, 12:00 pm PT / 3:00 pm EST = **Wed Dec 23, 1:30 am IST**. Submit a day early.

## Project basics

| Field | Value |
| --- | --- |
| Project name | ChangeGuard AI |
| Tagline (elevator pitch) | Know when a Jira sign-off no longer covers the story or the code. |
| Category | **Apps for Software Teams** |
| Bonus prize (primary) | **Best Agents with Rovo** |
| Other bonus materials (a submission can win at most one bonus) | Best app with Atlassian MCP *(only if T-1404 passes)*; Best Marketplace published app *(listing or review ticket link)*. Do not enter Teamwork Graph: not built. |
| Built with | Atlassian Forge, Jira Cloud, Rovo, Bitbucket Cloud, TypeScript, Forge UI Kit, Vitest |
| Video | `<YouTube URL, public>` |
| Install link | `<Forge distribution link from the production environment>` |
| Repository (if asked) | `<public repo URL, or "private, available to judges on request">` |
| Team | `<team member names>` |

## Bonus entry: Best Agents with Rovo

**What the agent does.** "ChangeGuard" is a `rovo:agent` with eight Forge `action` modules. It answers questions that today take a QA lead or release manager half an hour of clicking through history, the development panel and comments:

- "Which approved stories in PAY changed after sign-off, in the story or the code?"
- "Is release 2.4 ready? What is still stale?"
- "What changed in PAY-102 since QA approved it?"
- "Which commits landed on PAY-118 after QA signed off?"
- "Draft updated test cases for PAY-102." (The agent writes Given/When/Then from the changed criteria; nothing is created.)
- "Create the retest tasks for PAY-102." (The action first returns the list; it creates tasks only after the user says yes in the conversation.)

**How it is built.**

- Seven read actions (`GET`) and one write action (`CREATE`): get-change-impact, list-stale-approvals, get-requirement-history, get-code-activity, get-retest-plan, find-echoes, draft-test-updates, create-remediation-tasks.
- Every action runs **as the user**, so the agent never shows an issue the user cannot open.
- The actions call the same shared operations as the issue panel and project page, so the agent and the UI give the same answer from the same rules. The agent explains; it does not decide. Scores come from the deterministic rule engine, and answers cite issue keys, commit ids and rule ids.
- The actions are reusable: other Rovo agents can call them, and the same eight are exposed as MCP tools through `rovo:mcp`.

**Materials to show judges.**

- Manifest excerpt: the `rovo:agent` block and the eight `action` modules (`manifest.yml`).
- Video segments 7 and 8 (Rovo drafts the test; "Is release 2.4 ready?").
- Screenshot: the agent asking for confirmation before creating tasks.

*(Status: built and deployed to development; live answers still to be checked, T-1402/T-1403. The `find-echoes` action returns stored echoes; echo search itself is not built yet, so it returns none until T-0703 ships. Say so, or drop that starter.)*

## Inspiration

On payment teams we kept seeing the same failure. QA approves a story. A day later someone lowers a limit in the description, or pushes a "small refactor" to the story's branch. The approval stays green. Nobody reruns the tests, and the difference shows up in UAT or in production.

Jira records every edit and lists every commit, but it never connects the two to the sign-off. Nothing says "QA approved version 2 at commit a1b2c3; the story is now version 3 and two commits landed since". In regulated domains, that is also the question auditors ask: what exactly was approved?

## What it does

ChangeGuard treats a sign-off as covering **one version of the story and one state of the code**.

- **Story changes.** It keeps a version of each story's requirement fields, merges quick saves by the same person, splits acceptance criteria into items (AC-1, AC-2 …), and classes each change: cosmetic, editorial or material. A typo fix stays quiet; a changed number, a new exception or a changed criterion makes the sign-off stale.
- **Code changes.** A Bitbucket Cloud or GitHub webhook reports commits and pull requests that carry the issue key. A material commit after QA's sign-off makes it stale. Tests-only or docs-only commits do not; commits under a high-risk path such as `src/payment/**` raise the risk.
- **Sign-offs** come from status changes ("QA Approved", "PO Approved", "UAT Passed", found by name), from pull request events, or from a "Sign off" button in the panel.
- **Issue panel and sidebar.** A two-lane timeline (story versions and code), a headline ("QA sign-off is stale"), and tabs for what changed, code, impact, risk and history. The sidebar status gives the answer without opening the panel.
- **Explainable risk.** A 0–100 score from 17 named rules, each with points and a sentence. "Not relevant here" lowers a rule's weight for the project, with undo.
- **Actions, after confirmation.** Notify approvers, create retest tasks (once per change, never duplicated), re-approve, or mark a change as not material with a reason.
- **Project page.** Readiness per fix version, a filterable table of stale sign-offs, history per issue and a CSV export per release.
- **Release gate.** An opt-in workflow validator stops a chosen transition while a High or Critical sign-off is stale; admins can override with a logged reason.
- **JQL.** `changeguardStale = "true"`, `changeguardDrift = "code"`, `changeguardRisk`, ready to save as filters or board quick filters.
- **Rovo agent and MCP tools** over the same operations.

**Planned, not in this submission:** finding where an old value still appears in other issues and Confluence pages ("echoes"); owners and teams from Teamwork Graph; design document tracking; link suggestions for commits without an issue key; a "Use demo data" button.

## How we built it

- **One Forge app**, UI Kit (`render: native`) on the Node.js 22 runtime. Modules: `jira:issuePanel`, `jira:issueContext`, `jira:projectPage`, `jira:projectSettingsPage`, `jira:workflowValidator`, `jira:entityProperty`, `trigger` (issue created/updated, ignoring the app's own events), `webtrigger` (code webhooks, static responses), `rovo:agent`, eight `action` modules, `rovo:mcp`.
- **A pure rule engine** (`src/core/`): no Forge imports, no network, no clock. Time is passed in. It covers text normalisation, acceptance-criteria items that keep their ids across rewording, line and word diffs, number parsing (₹1,00,000 = 100000, lakh/crore, %, units), the materiality classifier, issue-key matching, file path patterns, code drift, the sign-off lifecycle and rules R1–R17.
- **Feature folders on a shared operations layer.** The panel, project page, validator, Rovo actions and MCP tools all call the same operations, so they never disagree (ADR-0001).
- **Tests first for the engine.** `<N>` automated tests *(519 on Dec 17; update)*, including golden tests that reproduce both worked examples exactly: PAY-102 requirement drift scores Critical and PAY-118 code drift scores 76 High, rule by rule.
- **Storage** in Forge's key-value store, one capped record per issue (20 versions, 50 code events, 50 history entries, 100 files per commit), and a small indexed issue property for JQL.
- **Who it acts as:** UI and agent read as the user; only triggers, the webhook and the validator act as the app.

## Challenges we ran into

- **Code events in a Jira app.** A Forge app cannot take Bitbucket events and run in Jira at the same time, and Jira's development information is not readable by Forge apps. We switched to repository webhooks sent to a Forge web trigger (ADR-0002), which also works for GitHub.
- **Bitbucket signatures behind the web trigger.** Every signed Bitbucket delivery failed HMAC verification, even though the body arrived byte for byte and our check accepted requests we signed ourselves. We could not reproduce Bitbucket's signature. We added a second, separate secret token in the webhook URL, compared in constant time, and kept full signature checks for GitHub.
- **No file lists in Bitbucket pushes.** Without them every commit counted as material, so a comment-only commit raised the risk from 55 to 75 in testing, and high-risk paths could never fire. We now fetch each linked commit's changed files from Bitbucket's API with a read-only token. That cost us the "Runs on Atlassian" eligibility, a trade-off we chose deliberately.
- **Late triggers.** An edit and a status change can arrive out of order. Early on, an edit made after QA approval was folded into the approved version, so the sign-off never went stale. We now read the Jira changelog in order, end the quick-save merge window at every status change, and err towards "stale" when the order is unclear.
- **Alert fatigue.** "Any edit resets approval" is easy and annoying. The classifier, per-criterion diffs, minor paths and merged saves exist so that typo fixes and test-only commits stay quiet.

## Accomplishments we are proud of

- Both halves of the problem, story and code, flag the same sign-off, and the panel says which side moved.
- The rule engine reproduces the PRD's worked examples exactly, and every point in a score is explainable.
- Writes to Jira happen only after a person confirms, and repeating an action never duplicates a comment or a task.
- It works on a fresh project with no settings: statuses and the acceptance criteria field are found by name.

## What we learned

- Approvals are not facts about an issue; they are facts about a version of it.
- Platform limits shape design: the webhook, the URL token and the Bitbucket file-list call all came from things we found out on a live site, not from the docs.
- Keeping the engine pure made every bug reproducible as a unit test.

## What's next for ChangeGuard

- Echo search: find where a removed value ("1,00,000") still appears in other issues and Confluence pages.
- Teamwork Graph: name the owners and teams of affected work.
- Design documents as sign-offs: design review on a Confluence page version.
- Link suggestions for commits without an issue key, and a code connection health card.
- Deployment drift: flag a production build that contains code QA never approved.
- A "Use demo data" button and a simulated push, so new users see code drift without a repository.

## Instructions for judges

`<Rewrite once T-1602 / T-1701 are done. Each step must be reproducible on a clean site.>`

1. **Install.** Open `<install link>` and install on your Jira Cloud site. No configuration needed to start.
2. **Demo data.** `<If the "Use demo data" button ships: Project page → ChangeGuard → Use demo data → Confirm.>` Otherwise: `<instructions for the seed script, or a pre-seeded site we provide>`.
3. **Story change.** Open PAY-102 (status QA Approved). Edit the description: change "₹1,00,000" to "₹50,000" and save. Within a few seconds the ChangeGuard panel shows "QA sign-off is stale" and a Critical risk.
4. **Code change.** Code drift needs a repository webhook. `<Either: a simulated signed push from the demo data (T-1602), or: steps to add the web trigger URL to a Bitbucket/GitHub repo — never paste our own token.>` Push a commit with "PAY-118" in the branch or message that changes `src/payment/…`; PAY-118 turns stale within a minute.
5. **Quiet changes.** Fix a typo in PAY-140; it stays green.
6. **Actions.** On PAY-102: Create retest tasks (confirm), then Sign off as QA → Re-approve current state.
7. **Project page.** Project sidebar → ChangeGuard: release 2.4 readiness and the stale table.
8. **Release gate (optional).** Project settings → ChangeGuard: switch on the gate and choose "Ready for Release"; add the "ChangeGuard release gate" validator to that transition in the workflow editor (company-managed project).
9. **Rovo.** Open Rovo chat, choose the ChangeGuard agent, ask "Is release 2.4 ready?". Rovo must be enabled on your site.
10. **MCP (optional).** Atlassian Administration → Apps → Connected apps → enable ChangeGuard's MCP tools; connect a client to `https://mcp.atlassian.com/forge/<appId>`.

## How it meets the technology requirement

ChangeGuard is a single Atlassian Forge app built during the hackathon period. It integrates **Jira** (issue panel, sidebar, project page, project settings, workflow validator, issue triggers, indexed issue property), **Rovo** (an agent and eight actions) and the **Atlassian MCP server** (`rovo:mcp`), and receives code activity from **Bitbucket Cloud** (and GitHub) through a Forge web trigger. Data is stored in Forge storage. Forge LLM is not used.

## Submission checklist (from requirements.md §1 and §8)

- [ ] Category: Apps for Software Teams
- [ ] Installation link (Forge distribution, production environment) tested on a second, clean site with no setup (T-1701)
- [ ] App keeps working on judges' sites through the judging period, Jan 5 – Feb 3, 2027 (`app.rovo` added to the manifest before Jan 5 for `rovo:mcp`; needs Forge CLI 16.2+)
- [ ] Judge instructions cover every configuration step and integration, including how to see code drift without our secrets
- [ ] Demo video under 5 minutes, public on YouTube, shows the app working as installed, no unlicensed music or third-party trademarks (T-1704)
- [ ] Bonus entry named with materials: Best Agents (manifest excerpt, video segment, screenshot)
- [ ] Optional bonus materials: MCP tool list and client recording; Marketplace listing URL or review ticket link
- [ ] Explanation of the technology requirement (section above)
- [ ] Built new for Codegeist (after Oct 27, 2026)
- [ ] Every feature claim checked against features.md; planned items labelled planned
- [ ] No secrets, tokens, webhook URLs or personal emails in the text, screenshots or video
- [ ] Devpost form submitted before Dec 22, 2026, 3:00 pm EST (Dec 23, 1:30 am IST)
