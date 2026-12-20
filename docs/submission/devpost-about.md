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
