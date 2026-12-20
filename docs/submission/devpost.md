# T-1705 Devpost submission text (draft)

Paste section by section into the Devpost form. Fill every `TODO(user)`. Before submitting, check each feature claim against `docs/features.md` and the production install: anything that fails its live check must be removed. Status updated Dec 20, 2026: 72 of 88 tasks passed live checks on the development site; production is deployed (version 2.0.0). Not live: `rovo:mcp` (the Forge CLI rejects the `app.rovo` block, so the MCP step is removed) and Teamwork Graph (admin grant pending).

**Deadline:** Tue Dec 22, 2026, 12:00 pm PT / 3:00 pm EST = **Wed Dec 23, 1:30 am IST**. Submit a day early.

**Status for submission (Dec 20):** passed live: Confluence design tracking, Confluence echoes, the Bitbucket merge checks (companion app), real Bitbucket pushes and PRs, link suggestions, likely code areas, release gate with override. Still to verify before claiming: Teamwork Graph enrichment and deployment drift. The main app uses Bitbucket API egress.

## Project basics

| Field | Value |
| --- | --- |
| Project name | ChangeGuard AI |
| Tagline (elevator pitch) | Know when a Jira sign-off no longer covers the story or the code. |
| Category | **Apps for Software Teams** |
| Bonus prize (primary) | **Best Agents with Rovo** |
| Other bonus materials (a submission can win at most one bonus) | Best app with Atlassian MCP: **not entered** (`rovo:mcp` is not deployable with the current Forge CLI); Best Marketplace published app *(listing or review ticket link)*. Teamwork Graph materials require a successful live check of T-1501/T-0408. |
| Built with | Atlassian Forge, Jira Cloud, Confluence, Rovo, Bitbucket Cloud, TypeScript, Forge UI Kit, Vitest |
| Video | https://youtu.be/uA6tG351Ftc |
| Install link | https://developer.atlassian.com/console/install/d5a087ef-39a4-4d75-b5e1-090700284c88?signature=AYABeOmOjsFqx6y6Vbwe8HlO0gcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBj7UhzwM4ZUS5bYhaCb0AcwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNJGk8czTmM9Mb6dlQIBEIA7DIwOsg8fTNt1%2BKVEs32gdK0jt1GlktGYM%2BslO9jvoDtzaxhLmjDDcDd4XQSj8ptymOzQJgrI3%2BB8yzwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHMZJk9oL%2B9BrYfaIziFHcmAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMWWUNkgIENyQwoyYXAgEQgDuIVS9l4iq3xTcc85ITPWQV5KAhiRWfgI198UeTAQ8fC3%2FelAEHeMj7V5lxDwLbDL6JxjKM1klHEf3FXwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdzqOJct2L5UWY0mlNHdIMkAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwfnsyiOvbiM5p%2BcwkCARCAO56WCsbBlRKvLWzxX4ZqgNJ4zctblYH2VOKQDBemzkIEDXUR%2FFNtbiR8pjJPFl%2FcUe4sBN4e0alJPtuZAgAAAAAMAAAQAAAAAAAAAAAAAAAAAP2uh8PnDv16Gl%2BcQaIU%2BN%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL8axrcOYWbgkvrqCp2N3SQRdN9kbD%2Byb5AvKnrOeBGgC7XJiKU%2FW0vMM4PURVMTEm5vznLru1vgZQOsIaM6%2Ff8eWk%3D&product=jira&product=confluence (production; Jira and Confluence, sharing with anyone) |
| Repository (if asked) | https://github.com/kuntal1461/changeguard-ai (must be public before submitting) |
| Team | TODO(user): team member names |

## Bonus entry: Best Agents with Rovo

**What the agent does.** "ChangeGuard" is a `rovo:agent` with eight Forge `action` modules. It answers questions that today take a QA lead or release manager half an hour of clicking through history, the development panel and comments:

- "Which approved stories in PAY changed after sign-off, in the story or the code?"
- "Is release 2.4 ready? What is still stale?"
- "What changed in PAY-102 since QA approved it, and where is the old limit still used?"
- "Which commits landed on PAY-118 after QA signed off?"
- "Draft updated test cases for PAY-102." (The agent writes Given/When/Then from the changed criteria; nothing is created.)
- "Create the retest tasks for PAY-102." (The action first returns the list; it creates tasks only after the user says yes in the conversation.)

**How it is built.**

- Seven read actions (`GET`) and one write action (`CREATE`): get-change-impact, list-stale-approvals, get-requirement-history, get-code-activity, get-retest-plan, find-echoes, draft-test-updates, create-remediation-tasks.
- Every action runs **as the user**, so the agent never shows an issue the user cannot open.
- The actions call the same shared operations as the issue panel and project page, so the agent and the UI give the same answer from the same rules. The agent explains; it does not decide. Scores come from the deterministic rule engine, and answers cite issue keys, commit ids and rule ids.
- `find-echoes` returns the other Jira issues that still mention a removed value and permitted Confluence page matches when that integration is available.
- The actions are reusable: other Rovo agents can call them.

**Materials to show judges.**

- Manifest excerpt: the `rovo:agent` block and the eight `action` modules (`manifest.yml`).
- Video segments 7 and 8 (Rovo drafts the test; "Is release 2.4 ready?").
- Screenshot: the agent asking for confirmation before creating tasks.

*(Rovo must be on the judge's site.)*

## Inspiration

On payment teams we kept seeing the same failure. QA approves a story. A day later someone lowers a limit in the description, or pushes a "small refactor" to the story's branch. The approval stays green. Nobody reruns the tests, and the difference shows up in UAT or in production.

Jira records every edit and lists every commit, but it never connects the two to the sign-off. Nothing says "QA approved version 2 at commit a1b2c3; the story is now version 3 and two commits landed since". In regulated domains, that is also the question auditors ask: what exactly was approved?

## What it does

ChangeGuard treats a sign-off as covering **one version of the story and one state of the code**.

- **Story changes.** It keeps a version of each story's requirement fields, merges quick saves by the same person, splits acceptance criteria into items (AC-1, AC-2 …), and classes each change: cosmetic, editorial or material. A typo fix stays quiet; a changed number, a new exception or a changed criterion makes the sign-off stale.
- **Code changes.** A Bitbucket Cloud or GitHub webhook reports commits and pull requests that carry the issue key. A material commit after QA's sign-off makes it stale. Tests-only or docs-only commits do not; commits under a high-risk path such as `src/payment/**` raise the risk.
- **Code connection.** A project page tab shows whether each repository is delivering and how many recent commits name an issue, with setup steps. Commits without an issue key get suggested issues with a confidence level and the reason; people confirm or reject them. Stories with no linked code get "likely code areas" learned from their components.
- **Sign-offs** come from status changes ("QA Approved", "PO Approved", "UAT Passed", found by name), from pull request events, or from a "Sign off" button in the panel.
- **Issue panel and sidebar.** A two-lane timeline (story versions and code), a headline ("QA sign-off is stale"), and tabs for what changed, code, impact, risk and history. The sidebar status gives the answer without opening the panel.
- **Echoes.** When a story drops a value, such as the old limit "1,00,000", ChangeGuard searches the project's other issues in every number form and lists the ones that still say it. Confluence page matches are available when the site grants the relevant access.
- **Explainable risk.** A 0–100 score from named rules, each with points and a sentence. "Not relevant here" lowers a rule's weight for the project, with undo.
- **Actions, after confirmation.** Notify approvers, create retest tasks (once per change, never duplicated), re-approve, or mark a change as not material with a reason.
- **Project page.** Readiness per fix version, a filterable table of stale sign-offs, history per issue; exports: a CSV audit export, a release sign-off pack and a release notes draft.
- **Release gate.** An opt-in workflow validator stops a chosen transition while a High or Critical sign-off is stale; admins can override with a logged reason.
- **JQL.** `changeguardStale = "true"`, `changeguardDrift = "code"`, `changeguardQaCodeStale = "true"`, `changeguardRisk`, ready to save as filters or board quick filters.
- **Rovo agent** over the same operations.
- **Bitbucket merge checks** (optional companion app): block a merge when the pull request names no issue, or when the story's QA sign-off needs a retest.
- **Demo tab.** "Use demo data" builds both worked examples in any project; "Simulate a push" shows code drift with no repository.

## How we built it

- **Main Jira Forge app**, UI Kit (`render: native`) on the Node.js 22 runtime. Modules: `jira:issuePanel`, `jira:issueContext`, `jira:projectPage`, `jira:projectSettingsPage`, `jira:workflowValidator`, `jira:entityProperty`, `trigger` (issue created/updated, ignoring the app's own events), `webtrigger` (code webhooks and an authenticated optional QA verdict endpoint), `consumer` (echo search queue), `rovo:agent`, eight `action` modules.
- **A pure rule engine** (`src/core/`): no Forge imports, no network, no clock. Time is passed in. It covers text normalisation, acceptance-criteria items that keep their ids across rewording, line and word diffs, number parsing (₹1,00,000 = 100000, lakh/crore, %, units), the materiality classifier, issue-key matching, file path patterns, code drift, the sign-off lifecycle, link inference and rules R1–R17.
- **Feature folders on a shared operations layer.** The panel, project page, validator and Rovo actions all call the same operations, so they never disagree. "Simulate a push" calls the same operation the real webhook uses.
- **Tests first for the engine.** 1,002 automated tests (`npm test`, Dec 20), including golden tests that reproduce both worked examples exactly: PAY-102 requirement drift scores Critical and PAY-118 code drift scores 76 High, rule by rule.
- **Storage** in Forge's key-value store, one capped record per issue (20 versions, 50 code events, 50 history entries, 10 echoes, 100 files per commit), and a small indexed issue property for JQL.
- **Who it acts as:** UI, Demo tab and agent act as the user; only triggers, the webhook, the echo worker and the validator act as the app.
- **Scopes:** Jira read/write, app storage, Confluence read/search, and read-only Teamwork Graph queries. The main app declares `api.bitbucket.org` for read-only file-list requests.

## Challenges we ran into

- **Code events in a Jira app.** A Forge app cannot take Bitbucket events and run in Jira at the same time, and Jira's development information is not readable by Forge apps. We switched to repository webhooks sent to a Forge web trigger, which also works for GitHub.
- **Bitbucket signatures behind the web trigger.** Every signed Bitbucket delivery failed HMAC verification, even though the body arrived byte for byte and our check accepted requests we signed ourselves. We could not reproduce Bitbucket's signature. We added a second, separate secret token in the webhook URL, compared in constant time, and kept full signature checks for GitHub.
- **No file lists in Bitbucket pushes.** Without them every commit counted as material, so a comment-only commit raised the risk from 55 to 75 in testing, and high-risk paths could never fire. We now fetch each linked commit's changed files from Bitbucket's API with a read-only token. That cost us the "Runs on Atlassian" eligibility, a trade-off we chose deliberately.
- **Late triggers.** An edit and a status change can arrive out of order. Early on, an edit made after QA approval was folded into the approved version, so the sign-off never went stale. We now read the Jira changelog in order (paging back as far as needed), take each version's time from Jira's edit, end the quick-save merge window at every status change, and err towards "stale" when the order is unclear.
- **Judges without a repository.** Code drift needs a webhook and secrets that a judge does not have. The Demo tab's "Simulate a push" feeds a marked sample commit through the same code path, so code drift is visible on any site.
- **Alert fatigue.** "Any edit resets approval" is easy and annoying. The classifier, per-criterion diffs, minor paths and merged saves exist so that typo fixes and test-only commits stay quiet.

## Accomplishments we are proud of

- Both halves of the problem, story and code, flag the same sign-off, and the panel says which side moved.
- The rule engine reproduces our two worked examples exactly, and every point in a score is explainable.
- Writes to Jira happen only after a person confirms, and repeating an action never duplicates a comment or a task.
- It works on a fresh project with no settings: statuses and the acceptance criteria field are found by name, and the demo builds itself with the site's own issue types.

## What we learned

- Approvals are not facts about an issue; they are facts about a version of it.
- Platform limits shape design: the webhook, the URL token and the Bitbucket file-list call all came from things we found out on a live site, not from the docs.
- Keeping the engine pure made every bug reproducible as a unit test.

## What's next for ChangeGuard

- Complete live verification of Teamwork Graph enrichment and publishing findings into the graph.
- Per-site webhook secrets, so every team can connect its own repository from the Code connection tab.
- Distribute the Bitbucket companion app (merge checks) alongside the Jira app.
- Validate deployment drift against real eligible deployment records.

## Instructions for judges

The in-app demo requires a Jira Cloud site and a project admin; repository setup is optional. Allow several minutes for the core demo and additional time for the optional integrations. You need to be an admin of one Jira Software project (company-managed or team-managed; a new empty project is best).

1. **Install.** Open the installation link above, pick your site and install ChangeGuard (tick Jira; tick Confluence too if your site has it).
2. **Open the project page.** In your project's sidebar, open **ChangeGuard** (under Apps if the sidebar groups them). Choose the **Demo** tab.
3. **Use demo data.** Click **Use demo data**, then **Add demo data** in the dialog. ChangeGuard creates 8 issues as you (all labelled `changeguard-demo`), edits the limit story twice and records sign-offs from you. Allow up to two minutes; if it stops part way, click again and it carries on. Running it twice creates nothing new.
4. **Story change.** Click **Open** next to "Implement payment transaction limit". The ChangeGuard panel says the **QA sign-off is stale**: QA approved v2 (₹1,00,000) and the story is now v3 (₹50,000, premium customers exempt). Look at:
   - **What changed**: the number struck and replaced, the new exemption.
   - **Impact**: the three linked tests to rerun. On a site without a "Test" issue type they are linked with "relates to" and still count as tests, because their titles start with "Test:".
   - **Risk**: each rule with its points and a sentence.
   - **History**: v3 with the reason "Compliance asked for a lower cap".
   - The sidebar status ("Stale") gives the same answer without opening the panel.
5. **Echo.** After a minute, reload the limit story. ChangeGuard lists "Show the transaction limit in the confirmation email" as still mentioning ₹1,00,000. (The search runs in the background, once per version.)
6. **Code change.** Open the rounding story ("Round limit checks to two decimals"): QA approved it on the code it tested, so its sign-offs are current. Back on the Demo tab, click **Simulate a push**. ChangeGuard records a sample commit, "Refactor limit rounding [simulated]", changing `src/payment/Rounding.java` and `LimitValidator.java`, through the same code path a real repository webhook uses. Reload the rounding story: the code lane turns red and the **Code** tab marks the commit as material. *(Optional: in the project settings, add `src/payment/**` as a high-risk path before simulating, and the risk rises.)*
7. **Quiet changes.** Fix a typo in the limit story's description, or reword a sentence without changing its meaning. No new stale sign-off appears.
8. **Act on it.** On the limit story: **Create retest tasks** (a confirmation lists the tests first; clicking again creates no duplicates), **Notify** the approvers, then **Sign off** → re-approve the current state. The headline turns green and the History tab keeps every step.
9. **Project page.** The **Releases** tab lists every stale sign-off in the project with filters. Readiness cards appear per unreleased fix version: the demo creates none, so create a version (for example 2.4) and add it to the demo stories to see one. Adding a fix version counts as a material change, so it also makes that story's sign-offs stale. The **Exports** tab gives the CSV audit export, the release sign-off pack and the release notes draft for a version.
10. **Rovo** (if Rovo is on your site). Open Rovo chat, choose the **ChangeGuard** agent and ask, with your own project and issue keys: "Which approved stories in `<project key>` changed after sign-off?", "What changed in `<limit story key>` since QA approved it?", "Which commits landed on `<rounding story key>` after QA signed off?", "Draft updated test cases for `<limit story key>`."
11. **Release gate (optional, company-managed project).** Project settings → ChangeGuard: switch the gate on and choose a status such as "Ready for Release". Then add the "ChangeGuard release gate" validator to that transition in the workflow editor. Moving a story with a stale High or Critical sign-off to that status is blocked.

**Optional Bitbucket merge checks.** The companion must be installed separately and configured by the administrators as described in [the companion README](../../companion/bitbucket/README.md). The in-app judge demo uses Jira only.

**Cleaning up.** Search `labels = changeguard-demo` and delete the demo issues.

**Connecting a real repository.** The **Code connection** tab shows project admins the webhook address and setup steps for Bitbucket Cloud and GitHub. The address needs a secret token held by the app's administrators, so judges should use **Simulate a push**, which exercises the same code path.

## How it meets the technology requirement

ChangeGuard’s Jira app was built on Atlassian Forge during the hackathon period. It integrates **Jira** (issue panel, sidebar, project page, project settings, workflow validator, issue triggers, indexed issue property), **Rovo** (an agent and eight actions) and receives code activity from **Bitbucket Cloud** (and GitHub) through a Forge web trigger. It also reads permitted Confluence page metadata and search matches. Data is stored in Forge storage. Forge LLM is not used. The app makes one outbound call, to `api.bitbucket.org` for commit file lists, so it is not "Runs on Atlassian".

## Submission checklist (from requirements.md §1 and §8)

- [ ] Category: Apps for Software Teams
- [ ] Installation link (Forge distribution, production environment) tested on a second, clean site with no setup, following the judge instructions above word for word (T-1701)
- [ ] App keeps working on judges' sites through the judging period, Jan 5 – Feb 3, 2027 (enable `app.rovo` before Jan 5; verified CLI 16.2.0 schema currently rejects it, so recheck a compatible CLI release)
- [ ] Judge instructions cover every configuration step and integration, including how to see code drift without our secrets (Simulate a push)
- [ ] Demo video under 5 minutes, public on YouTube, shows the app working as installed, no unlicensed music or third-party trademarks (T-1704)
- [ ] Bonus entry named with materials: Best Agents (manifest excerpt, video segment, screenshot)
- [ ] Optional bonus materials: Marketplace listing URL or review ticket link
- [ ] Explanation of the technology requirement (section above)
- [ ] Built new for Codegeist (after Oct 27, 2026)
- [ ] Every feature claim checked against features.md and the production install
- [ ] No secrets, tokens, webhook URLs or personal emails in the text, screenshots or video
- [ ] Devpost form submitted before Dec 22, 2026, 3:00 pm EST (Dec 23, 1:30 am IST)
