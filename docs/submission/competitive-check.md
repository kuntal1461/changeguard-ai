# T-1706 Competitive check

Checked Dec 17, 2026, from Atlassian Marketplace listings and Atlassian Community pages. Each app is described from its own listing only: we did not install or try them. Facts such as versions and install counts change often, so check the links again before you quote them.

**Searches run:** "suspect link", "requirement change", "approval", "commits after approval", "stale approval", "requirements traceability Jira", "reset approval when issue changes".

## Summary

The market has two groups of apps, and neither covers both sides of a sign-off.

1. **Approval apps** (Signoff, Approval Gate, Business Sign-off, Lock Fields, Change Decision Evidence). They make an approval stale, or stop the edit, when **Jira fields** change after approval. None of them looks at commits or pull requests.
2. **Traceability apps** (ArtUp Trace, Tracestitch, Requira, Requirement Drift Guard). They flag **links** as suspect when the requirement text changes. They track links and coverage, not whether a sign-off still covers the current text and code.

Code-side approval resets exist only **inside the code host**: Bitbucket Data Center can withdraw PR approvals when new commits arrive. That is a code review approval, and Jira never sees it.

We found no Marketplace app that marks a Jira sign-off stale when **linked commits land after it**. That is still ChangeGuard's clearest gap. The requirement-side idea ("an edit after approval makes the approval stale") is **no longer unique**: at least five apps do it. The pitch should lead with "requirement **and** code", not with "stale approvals" alone.

## Closest apps

| # | App (vendor) | What it does, per its listing | How ChangeGuard differs |
| --- | --- | --- | --- |
| 1 | [Signoff: Provable Approval Workflow for Jira](https://marketplace.atlassian.com/apps/2691457282/signoff-provable-approval-workflow-for-jira) (avakode) | Approval gates on transitions. Each signature stores a fingerprint of the fields it covered. Editing one makes the approval stale, closes the transition again, and shows the before and after. CSV export of decisions. Labelled "Runs on Atlassian". v4.6.0, Nov 8, 2026. | **Closest on the requirement side.** It does not track code: a commit after the signature leaves it valid. It does not tell a real change from a typo fix, score risk, find other places that still have the old value, or build a retest plan. No Rovo agent is listed. |
| 2 | [Approval Gate for Jira](https://marketplace.atlassian.com/apps/21996072/approval-gate-for-jira) (Ballon Apps) | Approvers requested from the issue panel. Changing summary, description, type, priority, labels, components, fix versions, due date or parent needs a new approval; comments, worklog and status do not. Optional workflow validator. v4.2.0, Oct 26, 2026. | Any edit to those fields resets approval, including a typo fix. ChangeGuard classes each change (cosmetic, editorial, material) per acceptance criterion and stays quiet on typo fixes. No code awareness, impact list or risk score. |
| 3 | [Business Sign-off & Approval for Jira](https://marketplace.atlassian.com/apps/1071447603/business-sign-off-approval-for-jira) (Cahaba Forge) | Approvers on an issue, phase gates, a "Require Decision" validator. Decisions can be reset and a re-review requested "when work changes" (the listing does not say whether this is automatic). 8 installs. | A general approval workflow. ChangeGuard does not replace approvals: it reads the ones teams already give (status changes or the panel button) and says when they stopped being true, and why. |
| 4 | [Lock Fields After Approval for Jira](https://marketplace.atlassian.com/apps/3770213783/lock-fields-after-approval-for-jira) | Prevents edits after approval: changes to locked fields are put back to the approved value within seconds. | The opposite approach. Requirements do change for good reasons (in our demo, compliance lowers a limit). ChangeGuard lets the change happen, then makes sure the right people retest and re-approve. |
| 5 | [Change Decision Evidence for JSM](https://marketplace.atlassian.com/apps/3043476428/change-decision-evidence-for-jira-service-management) (Bounded Signal Technologies) | Read-only. Compares chosen fields (e.g. summary, description) with their values at the last final approval, for Jira Service Management change requests. Says "Cannot determine" when history is unclear. v2.0.0, Aug 19, 2026. | Built for JSM change requests, not software stories. No code, no acceptance-criteria items, no actions. ChangeGuard keeps its own version history from the first event, so it does not depend on reading old changelog entries. |
| 6 | [ArtUp Trace](https://marketplace.atlassian.com/apps/2914407754/artup-trace-requirements-traceability-matrix-for-jira) (ArtUp Labs) | Coverage from existing links. A link turns suspect when the requirement's summary or description changes after the link was confirmed; one-click re-confirm. Snapshots and comparisons, CSV export. **Has a Rovo agent** ("what would a change to this issue affect?"). v2.1.0, Sep 28, 2026, 3 installs. | Suspect **links**, not stale **sign-offs**: it does not know who approved which version, or about the code. Also has a Rovo agent, so "has a Rovo agent" is not a differentiator on its own; ours answers code questions and creates retest tasks after the user confirms. |
| 7 | [Tracestitch](https://marketplace.atlassian.com/apps/1050890225/tracestitch-requirements-and-traceability-for-jira) (Great Work) | Every edit to chosen text fields creates a version; word-by-word compare of any two; every linked item is flagged until someone reviews the change. v2.1.0, Oct 23, 2026. | Same as above: link flags on text edits, no sign-off roles, no code. |
| 8 | [Requira](https://marketplace.atlassian.com/apps/2831389750/requira-requirements-traceability-for-jira) (Deviniti) | Requirements module with suspect links, locked baselines, redline compare, formal reviews with roles and approvals, test coverage matrix, PDF export. v3.9.0, Dec 11, 2026, 152 installs. | The most complete requirements tool in this list, and heavier: requirements live in its own structure. No code awareness listed. ChangeGuard works on ordinary Jira stories with no setup. |
| 9 | [Requirement Drift Guard](https://marketplace.atlassian.com/apps/1056029412/requirement-drift-guard-field-change-tracking-for-jira) (Dangel Studio) | Free Forge app. Freezes summary, description and priority when the issue first moves to In Progress, and flags later changes with a diff; one click acknowledges. v2.7.0, Sep 4, 2026, 1 install. | Requirement side only, three fields, development start only. No QA or product sign-offs, no code, no acceptance-criteria items. |

**Next to the Marketplace (not Jira apps):**

- [Auto Unapprove for Bitbucket Data Center](https://marketplace.atlassian.com/apps/1211449/auto-unapprove-for-bitbucket-data-center): removes reviewers' PR approvals when the source branch is updated. Code review only, Data Center only, invisible in Jira. A [Bitbucket Cloud request](https://jira.atlassian.com/browse/BCLOUD-23833) asks for the same on Cloud. A [Community thread](https://community.atlassian.com/forums/Bitbucket-questions/How-to-block-COMMITs-to-Approved-PRs/qaq-p/2868030) notes that a stale PR approval "is visible only in Bitbucket, not Jira", so it cannot stop a Jira ticket going to release. This is the gap ChangeGuard fills on the code side.
- Rovo Code Reviewer has an [acceptance-criteria check](https://community.atlassian.com/forums/Rovo-for-Software-Teams-Beta/Introducing-acceptance-criteria-checks-in-Code-Reviewer/ba-p/3066586) for pull requests. We could not read the article body. As far as we know it checks a PR against the story's criteria at review time; it does not record who signed off which version. **Unverified: read the article before mentioning it.**
- Jira automation and scripting apps can reset a field or comment when an issue is edited after approval ([Community thread](https://community.atlassian.com/forums/Jira-questions/Implement-reapproval-workflow-after-issue-changed-updated/qaq-p/1033718)). That fires on every edit and has no idea of what changed.

## What this means for the pitch

- **Lead with:** "A sign-off covers the story *and* the code QA tested. A change on either side makes it stale." No app we found does the code half in Jira.
- **Second:** material vs cosmetic per acceptance criterion and per file path. Approval Gate and Signoff reset on any edit to a watched field.
- **Third:** explainable risk score and a path to the fix (retest tasks, re-approval, "not material" with a reason, release gate).
- **Do not claim** "the only app that flags stale approvals" or "the only one with a Rovo agent". Both are false.
- **Echoes** (old value still present elsewhere) would be unique in this list, but echo search is **not built yet** (T-0703). Claim it only if it ships.

## Proposed PRD competitive table (replaces the table in `docs/prd.md`; not applied)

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

Replace the PRD's note "The first three rows come from general market knowledge and have not been checked" with: "Checked on the Marketplace on Dec 17, 2026; see `docs/submission/competitive-check.md`. ALM and test-management rows not rechecked." Mirror the change into `docs/source/` as CLAUDE.md requires.

Still to do from the original task: review other Codegeist 2026 entries in the Devpost gallery once it is public.
