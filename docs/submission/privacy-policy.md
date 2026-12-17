# ChangeGuard privacy policy (draft)

> **Draft for review.** Publish on a public page and link it from the Marketplace listing. Fill in every `<placeholder>`. This is not legal advice; have it checked if you can. Facts below match the code and `docs/architecture.md` on Dec 17, 2026; update this page when the data the app stores changes.

**Last updated:** `<date>`
**App:** ChangeGuard for Jira Cloud (the "app")
**Provider:** `<team or legal name>` ("we")
**Contact:** `<support email>`

## Summary

- ChangeGuard runs on Atlassian Forge. Its data is kept in Forge storage, which Atlassian hosts for your Jira site. We do not run our own servers or databases, and we cannot browse your data.
- The app reads Jira issues and code activity (commit ids, messages, branches, file paths, times). It never reads or stores your source code.
- It makes one kind of call outside Atlassian: a read-only request to the Bitbucket Cloud API (`api.bitbucket.org`) for the list of files a commit changed.
- We do not sell, rent or share your data, and we do not use it for advertising or to train AI models.
- Uninstalling the app removes the app's stored data (see "Deletion").

## What the app stores, and why

All of this is kept in the app's Forge storage for your site.

| Data | Why | Kept for |
| --- | --- | --- |
| The text of each tracked issue's requirement fields (summary, description, acceptance criteria, components, fix versions, priority, labels), plus a fingerprint of that text | To tell when the story changed after a sign-off, and to show what changed | Last 20 versions per issue. Full text only for the latest version and for versions someone signed off. Signed-off versions are kept while they are needed for comparison |
| Sign-offs: role, Atlassian account id of the person, time, the story version and code they covered, and how they were given (status change, PR event or button) | To know which sign-offs are still current | For the life of the issue record |
| Code activity linked to an issue by its key: commit id, message, branch, pull request number and title, time, the files changed, and the commit author as the code host sends it (an account id, a username, or the author name and email written in the commit) | To tell when the code changed after a sign-off | Last 50 code events per issue; at most 100 file paths per pull request or commit |
| Reasons people type ("Why did this change?", "not material" reasons, release gate override reasons) and the person's account id | Audit history | Last 50 history entries per issue; overrides until replaced |
| Risk score, the rules that fired, the list of affected tests and linked items | To show the panel, project page and Rovo answers quickly | Replaced on each change |
| Project settings: status mapping, acceptance criteria field, rule weights, file path patterns, release gate settings; the last 50 "Not relevant here" rule changes | To apply your project's choices | Until changed or uninstalled |
| Small bookkeeping records: which comments and retest tasks were already created for a change, so they are not created twice | To avoid duplicates | Last 20 entries per issue |

The app also writes a small **issue property** named `changeguard` on tracked issues (stale yes/no, risk score, band, which roles are stale, and whether the story or the code changed) so that you can search with JQL. This is stored by Jira as part of the issue.

**Personal data.** The app stores Atlassian account ids, the reasons people type, and commit author details as your code host sends them. Bitbucket may send an author's name and email when the commit is not matched to a Bitbucket account. The app does not store display names from Jira, and it does not collect data about people who do not use your Jira site or repositories.

## What the app does in Jira

- **Reads** issues, their history, links and remote links, statuses, fields, fix versions and project permissions.
- **Writes**, only after a person confirms in the app or in Rovo: comments that mention the approvers, retest tasks and their issue links, and saved filters. These are created as that person. One exception is opt-in: a project admin can switch on an automatic comment for High and Critical risk, which the app writes as itself. It is off by default.
- **Writes** the `changeguard` issue property after each assessment (described above).

What a person sees in ChangeGuard is limited to what they can already see in Jira: the panel, project page and Rovo actions read as that person.

## Data that leaves Atlassian

**Bitbucket Cloud file lists.** When a webhook reports a commit that links to a tracked issue, the app asks `api.bitbucket.org` which files that commit changed. It uses a **read-only** repository access token that your administrator creates in Bitbucket and stores as an encrypted Forge variable. The request sends the workspace, repository name and commit id. Bitbucket returns file paths and change counts. No Jira data is sent. At most 20 commits per delivery and 100 files per commit are fetched.

**Webhooks into the app.** Bitbucket or GitHub send push and pull request events to the app's Forge web trigger URL. These are checked (signature or a secret token in the URL) before anything is stored.

**No other outside calls.** No analytics, tracking or advertising services. No third-party AI services. Rovo, which answers questions in chat, is Atlassian's own service and is governed by Atlassian's terms.

## Logs

Forge keeps app logs for a limited time under Atlassian's policies. ChangeGuard's logs contain issue keys and ids, project keys and error messages. They are not designed to contain issue text. We can see these logs only for our own development sites, and only as Forge allows.

## Where data is stored and how it is protected

Data is stored in Atlassian's Forge platform for your site. Atlassian encrypts it at rest and in transit and handles data residency as described in its Forge documentation. Secrets (the webhook secret, the URL token and the Bitbucket token) are stored as encrypted Forge variables and are never shown in the app.

## Deletion

- **Uninstall.** When the app is uninstalled from a site, Atlassian deletes the app's Forge storage for that site under its Forge data-retention policy. `<Confirm the current retention period in the Forge storage docs before publishing.>`
- **Left in Jira after uninstall.** Things the app created in Jira belong to your site: comments, retest tasks, issue links, saved filters, and the `changeguard` issue property. Delete them in Jira if you want them gone.
- **On request.** Ask us at `<support email>` for help removing data for one issue or project.

## Your rights

Data about you is held in your organisation's Jira site. Contact your site administrator first. You can also contact us at `<support email>` and we will help as far as Forge allows us to.

## Changes

We will update this page when the data the app stores or sends changes, and change the "Last updated" date.

## Contact

`<support email>`
