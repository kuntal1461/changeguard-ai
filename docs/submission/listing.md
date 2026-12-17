# T-1702 Marketplace listing draft

Draft copy for the Atlassian Marketplace listing (free app, Jira Cloud). Check every field's length limit in the partner portal when you paste; trim the long description first if needed.

**Claim rule.** The listing describes only what is built. Items marked *(planned)* below must be removed, or confirmed as shipped, before you submit. Status comes from `docs/features.md` on Dec 17, 2026.

## Name

**ChangeGuard for Jira** *(suggested)* — or keep **ChangeGuard AI**.

Open question: the risk engine is deterministic rules, and the only AI is the Rovo agent. "AI" in the name invites the question "where is the AI?". "ChangeGuard for Jira" is safer for the listing; the Devpost project can still be "ChangeGuard AI".

## Tagline

Know when a sign-off no longer covers the story or the code.

*(Alternatives: "Flag approvals that went stale after the story or the code changed." / "QA approved it. Then it changed. ChangeGuard tells you.")*

## Short description

ChangeGuard marks QA and product sign-offs as stale when the story or its linked code changes after approval. It shows what changed, scores the risk with clear rules, and helps you retest and re-approve.

## Long description

**The problem.** QA approves a story. The next day the product owner lowers a limit in the description, or a developer pushes a "small refactor" to the story's branch. Jira still shows the story as approved. Teams find out in UAT or in production.

**What ChangeGuard does.** A sign-off covers one version of the story and one state of the code. ChangeGuard remembers both. When either side changes in a way that matters, it marks the sign-off stale and tells you why.

- **Story changes.** ChangeGuard keeps a version of the story each time its requirement fields change (summary, description, acceptance criteria, components, fix versions, priority, labels). Quick saves by the same person are merged into one version. A typo fix or a rewording stays quiet. A changed number, a new exception or a changed acceptance criterion makes the sign-off stale.
- **Code changes.** Add one webhook to your Bitbucket Cloud or GitHub repository. Commits and pull requests that carry the issue key are recorded on the issue. A commit after QA's sign-off that touches real code makes the sign-off stale. Commits that touch only tests or docs do not. Changes under a path you mark as high risk (for example `src/payment/**`) raise the risk.
- **One answer in the issue.** The ChangeGuard panel shows the story versions, the commits and each sign-off, with a headline such as "QA sign-off is stale: QA approved v1; the story changed since". Tabs show what changed (word by word, with changed numbers called out), the code, the tests and linked work affected, the risk rules, and the history. A small status in the issue sidebar gives the answer without opening anything.
- **Explainable risk.** Every score from 0 to 100 is a list of named rules with points and a plain sentence each. "Not relevant here" on a rule lowers its weight for your project, and you can undo it.
- **From finding to fix.** After you confirm: notify the approvers with one comment, create retest tasks linked to the story, re-approve the current state, or mark the change as not material with a reason. Every decision is kept in the history, and you can undo your own.
- **Release view.** The ChangeGuard project page shows readiness per unreleased fix version and every stale sign-off, with filters, plus a CSV export per version for audits.
- **Optional release gate.** A workflow validator can stop a story moving to a status you choose (for example "Ready for Release") while a High or Critical sign-off is stale. Project admins can allow an override with a reason, which is logged.
- **Ask in Rovo.** The ChangeGuard Rovo agent answers "Which approved stories in PAY changed after sign-off?", "Is release 2.4 ready?" or "Which commits landed on PAY-118 after QA signed off?", with issue keys and commit ids. It can create the retest tasks after you confirm.
- **Search and boards.** Ready-made JQL such as `changeguardStale = "true"` and `changeguardDrift = "code"` for board quick filters and saved filters.

**No setup to start.** ChangeGuard finds your acceptance criteria field and maps statuses such as "QA Approved" and "PO Approved" by name. Story tracking starts as soon as the app is installed. Connecting a repository is one webhook.

**Privacy.** ChangeGuard reads code metadata only (commit ids, messages, branches, file paths, times), never your source code. Data stays in Atlassian's Forge storage on your site. The only outside call is a read-only request to Bitbucket's API for the list of files a commit changed.

*(Planned, do not list until built: echo search for old values in other issues and Confluence pages; owners and teams from Teamwork Graph; design document tracking; link suggestions for commits without an issue key; a "Use demo data" button.)*

## Highlights (3)

Each highlight has a title, a short line and one screenshot.

1. **A sign-off covers the story and the code**
   When the story or its code changes after approval, ChangeGuard marks the sign-off stale and says which side moved.
   *Screenshot: the panel timeline on PAY-102, QA's marker on v2 and a red run to v3.*

2. **See exactly what changed, and what it puts at risk**
   Word-by-word changes, the commits after sign-off, the tests to rerun, and a risk score made of named rules.
   *Screenshot: the Risk tab on PAY-118 with each rule, its points and its reason.*

3. **Fix it in Jira, or ask Rovo**
   Create retest tasks, notify QA or re-approve after you confirm. Ask the ChangeGuard Rovo agent whether a release is ready.
   *Screenshot: Rovo chat answering "Is release 2.4 ready?" with issue links.*

## Screenshot plan

Take all screenshots on the seeded PAY demo data, light theme, 1840 × 900 or the size the portal asks for. No real names: use the demo accounts. Crop out the browser address bar and **never show Bitbucket's webhook settings or request log** (the webhook URL contains a secret token).

| # | Screen | What must be visible | Caption |
| --- | --- | --- | --- |
| 1 (hero) | PAY-102 issue view, ChangeGuard panel open | Two-lane timeline: story lane v1 → v2 → v3, code lane with PR #41; QA marker on v2; red run to v3; headline "QA sign-off is stale"; risk band Critical | A sign-off covers one version of the story and the code QA tested. When either changes, you see it here. |
| 2 | PAY-102, What changed tab | Before/after text, struck and added words, changed number called out; From/To version picker | See exactly what changed since QA approved, word by word. |
| 3 | PAY-118, Code tab | Commit "Refactor limit rounding" after QA's sign-off, files `src/payment/Rounding.java` and `LimitValidator.java`, "material" and high-risk marks | A commit after sign-off that touches payment code makes QA's approval stale. Test-only commits stay quiet. |
| 4 | PAY-118, Risk tab | Score 76 High, rules R1, R13, R14, R7, R8, R9 with points and reasons; "Not relevant here" buttons | Every point in the score has a named rule and a reason. Tune it with one click. |
| 5 | Panel action dialog | "Create retest tasks" confirmation listing PAY-110, PAY-111, PAY-112 | Create retest tasks, notify QA or re-approve, always after you confirm. |
| 6 | Project page | Release 2.4 card with counts by kind of change and band; stale table with filters | See which approvals in a release still hold, before you ship. |
| 7 | Workflow transition blocked | The release gate message on moving PAY-102 to Ready for Release | Optional release gate: stop a release while a High or Critical sign-off is stale. |
| 8 | Rovo chat | "Is release 2.4 ready?" answered with issue keys and commit ids | Ask the ChangeGuard agent in Rovo. |
| 9 | Issue sidebar | The ChangeGuard status lozenge with one line of cause | The answer at a glance, without opening anything. |

Screenshots 6, 7 and 8 depend on live checks still pending (T-1101, T-1104, T-1403). Screenshot 1's score is **94 only if echo search ships** (rule R11 adds 10); without it PAY-102 scores 84, still Critical. Write captions without the number.

## Other listing fields

| Field | Value |
| --- | --- |
| Category | Project management / Testing & QA *(pick from the portal's list)* |
| Hosting | Cloud; built on Forge |
| Products | Jira (Software projects). Code from Bitbucket Cloud or GitHub through a webhook |
| Price | Free |
| Support contact | `<support email>` |
| Support / documentation URL | `<support page URL>` *(public page, e.g. GitHub Pages; see requirements.md §2)* |
| Privacy policy URL | `<privacy policy URL>` (publish `privacy-policy.md` there) |
| Data security answers | See `data-security.md` |
| Vendor (partner) name | ChangeGuard |
| "Runs on Atlassian" | **No.** The app calls `api.bitbucket.org` for commit file lists (ADR-0002 amendment 2). Do not claim the badge. |
| Keywords | stale approval, sign-off, QA, requirement change, code drift, retest, release readiness, traceability, audit |

## Before you submit

- [ ] Remove or confirm every *(planned)* item.
- [ ] Production deploy and distribution link done (T-1701); the listing points at the production app.
- [ ] Support and privacy pages published; links work without login.
- [ ] Screenshots retaken after the last UI change; no tokens, personal emails or real customer data visible.
- [ ] Keep the review ticket link for the Devpost "Best Marketplace" entry, even though our primary bonus is Best Agents.
