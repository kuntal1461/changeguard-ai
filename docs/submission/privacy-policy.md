# ChangeGuard privacy policy (draft)

> **Draft for review.** Publish on a public page and link it from the Marketplace listing. Fill in every `TODO(user)`. This is not legal advice; have it checked if you can. Facts below match the code and `docs/architecture.md` on Dec 18, 2026; update this page when the data the app stores or sends changes.

**Last updated:** TODO(user): date of publishing
**App:** ChangeGuard for Jira Cloud (the "app")
**Provider:** TODO(user): team or legal name ("we")
**Contact:** TODO(user): support email (a team address)

## Summary

- ChangeGuard runs on Atlassian Forge. Its data is kept in Forge storage, which Atlassian hosts for your Jira site. We do not run our own servers or databases, and we cannot browse your data.
- The app reads Jira issues, code activity (commit ids, messages, branches, file paths, times), and permitted Confluence and Teamwork Graph metadata when those integrations are available. It never reads or stores your source code.
- It makes one kind of call outside Atlassian: a read-only request to the Bitbucket Cloud API (`api.bitbucket.org`) for the list of files a commit changed.
- We do not sell, rent or share your data, and we do not use it for advertising or to train AI models.
- Uninstalling the app removes the app's stored data (see "Deletion").

## What the app stores, and why

All of this is kept in the app's Forge storage for your site.

| Data | Why | Kept for |
| --- | --- | --- |
| The text of each tracked issue's requirement fields (summary, description, acceptance criteria, components, fix versions, priority, labels), plus a fingerprint of that text | To tell when the story changed after a sign-off, and to show what changed | Last 20 versions per issue. Full text only for the latest version and for versions someone signed off. Signed-off versions are kept while they are needed for comparison |
| Sign-offs: role, Atlassian account id of the person, time, the story version and code they covered, and how they were given (status change, pull request event or button) | To know which sign-offs are still current | For the life of the issue record |
| Code activity linked to an issue by its key: commit id, message, branch, pull request number and title, time, the files changed, and the commit author as the code host sends it (an account id, a username, or the author name and email written in the commit) | To tell when the code changed after a sign-off | Last 50 code events per issue; at most 100 file paths per pull request or commit |
| Code connection: for each repository that sends webhooks, its name, delivery times and counts, and its last 50 commits marked linked or not; the last 50 commits and pull requests that named no issue (first line of the message or title, branch, author, up to 30 file paths, pull request description up to 1,000 characters); which suggested links people confirmed or rejected, with their account id; a map from components to code folders | To show whether code is connected, to suggest the issue for commits without an issue key, and to suggest likely code areas | Up to 20 repositories; last 50 unlinked items; last 200 decisions of each kind per project; 30 components × 20 folders per project |
| Echoes: for a story that dropped a value (such as an old limit), up to 10 other Jira issues or Confluence pages that still mention it, with a bounded matched excerpt | To show where the old value still lives | Replaced when the story changes again |
| Reasons people type ("Why did this change?", "not material" reasons, release gate override reasons) and the person's account id | Audit history | Last 50 history entries per issue; overrides until replaced |
| Design document metadata (linked Confluence page id, title and version number, and repository design-file metadata) | Detect changes after a design sign-off | Up to 10 docs × 20 versions per tracked issue |
| Teamwork Graph commit, pull request and deployment metadata | Verify link and deployment evidence when available | Bounded per tracked issue |
| Risk score, the rules that fired, the list of affected tests and linked items | To show the panel, project page and Rovo answers quickly | Replaced on each change |
| Project settings: status mapping, acceptance criteria field, rule weights, file path patterns, release gate settings; the last 50 "Not relevant here" rule changes | To apply your project's choices | Until changed or uninstalled |
| Demo progress: which demo steps finished, the keys of the demo issues, the account id of the admin who ran it, and the number of simulated pushes | So "Use demo data" never creates the same issues twice and can carry on after an interruption | One record per project that used the demo |
| Small bookkeeping records: which comments and retest tasks were already created for a change, so they are not created twice | To avoid duplicates | Last 20 entries per issue |

The app also writes a small **issue property** named `changeguard` on tracked issues (stale yes/no, risk score, band, which roles are stale, and whether the story or the code changed) so that you can search with JQL. This is stored by Jira as part of the issue.

**Personal data.** The app stores Atlassian account ids, the reasons people type, and commit author details as your code host sends them. Bitbucket may send an author's name and email when the commit is not matched to a Bitbucket account. The app does not store display names or email addresses from Jira, and it does not collect data about people who do not use your Jira site or repositories.

## What the app does in Jira

- **Reads** issues, their history, links, statuses, fields, fix versions and project permissions, and searches issues with JQL.
- **Writes**, only after a person confirms in the app or in Rovo: comments that mention the approvers, retest tasks and their issue links, saved filters, and links from an issue to a commit or pull request (when someone confirms a suggested link). These are created as that person. One exception is opt-in: a project admin can switch on an automatic comment for High and Critical risk, which the app writes as itself. It is off by default.
- **Demo data**, only when a project admin clicks "Use demo data" and confirms: creates 8 example issues in that project as that admin, labelled `changeguard-demo`, and edits and signs off two of them. "Simulate a push" records a sample commit inside the app; it does not touch any repository.
- **Writes** the `changeguard` issue property after each assessment (described above).

What a person sees in ChangeGuard is limited to what they can already see in Jira: the panel, project page and Rovo actions read as that person, and linked issues or echoes they cannot open are left out.

## Data that leaves Atlassian

**Optional Bitbucket merge checks.** If the site admin separately installs and configures the Bitbucket companion app, it sends up to 10 Jira issue keys, the head commit SHA and up to 100 changed file paths to the authenticated Jira Forge installation. It receives only a QA verdict for each allowed requested key. The admin configures the project allowlist and must select projects whose QA status can be shared with the repository’s merge-check viewers. These requests are not persisted.

**Bitbucket Cloud file lists.** When a webhook reports a commit, the app asks `api.bitbucket.org` which files that commit changed. It uses a **read-only** repository access token stored as an encrypted Forge variable. The request sends the workspace, repository name and commit id. Bitbucket returns file paths and change counts. No Jira data is sent. At most 20 commits per delivery and 100 files per commit are fetched. Without a token, no request is made.

**Webhooks into the app.** Bitbucket or GitHub send push and pull request events to the app's Forge web trigger address. These are checked (signature or a secret token in the address) before anything is stored.

**No other outside calls.** No analytics, tracking or advertising services. No third-party AI services. Rovo, which answers questions in chat, is Atlassian's own service and is governed by Atlassian's terms.

## Logs

Forge keeps app logs for a limited time under Atlassian's policies. ChangeGuard's logs contain issue keys and ids, project keys and error messages. They are not designed to contain issue text. We can see these logs only as Forge allows.

## Where data is stored and how it is protected

Data is stored in Atlassian's Forge platform for your site. Atlassian encrypts it at rest and in transit and handles data residency as described in its Forge documentation. Secrets (the webhook secret, the URL token and the Bitbucket token) are stored as encrypted Forge variables and are never shown in the app.

## Deletion

- **Uninstall.** When the app is uninstalled from a site, Atlassian deletes the app's Forge storage for that site under its Forge data-retention policy. TODO(user): confirm the current retention period in the Forge storage docs before publishing.
- **Left in Jira after uninstall.** Things the app created in Jira belong to your site: comments, retest tasks, issue links, links to commits, saved filters, demo issues (label `changeguard-demo`) and the `changeguard` issue property. Delete them in Jira if you want them gone.
- **On request.** Ask us at TODO(user): support email, for help removing data for one issue or project.

## Your rights

Data about you is held in your organisation's Jira site. Contact your site administrator first. You can also contact us at TODO(user): support email, and we will help as far as Forge allows us to.

## Changes

We will update this page when the data the app stores or sends changes, and change the "Last updated" date.

## Contact

TODO(user): support email (a team address, not a personal one)
