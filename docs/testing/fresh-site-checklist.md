# T-1604 Fresh-site install test (checklist)

**Goal (PRD "Time to first value"):** from install to the first tracked change in **under 2 minutes**, with **no setup**.
**Pass:** step 3 (first tracked change) is done before the stopwatch shows 2:00. Steps 4 to 7 must also work with no settings. Their times are recorded too, but they do not count toward the 2 minutes.

Run this as the judge would: on a **second, clean Jira Cloud site**. That means no custom statuses, no "Test" issue type, no acceptance criteria field and no ChangeGuard settings. Do not open the ChangeGuard settings page at any point.

## Before you start (not timed)

1. Create a free Jira Cloud site (or use a spare one). It must not have had ChangeGuard installed before.
2. Create one project from Jira's **Kanban** or **Scrum** template. Use **team-managed** or **company-managed**, and write down which. Do not add statuses, fields or issue types. Example key: `KAN`.
3. Make sure you are a site admin and a project admin (the default when you created the site).
4. On your machine, build the app at the commit under test, so the code that runs matches this test. Then install it on the new site:
   `forge install --site <new-site>.atlassian.net --product jira -e development`
   You need the user's go-ahead before running this. The command changes a live site.
   **Start the stopwatch when the install command reports success.**
5. Have a second browser tab ready for `forge logs -e development --since 15m`, in case something fails.

## Timed steps

| # | Do this | Expect | Time |
|---|---|---|---|
| 1 | Create an issue in the project. Summary: `Checkout limit`. Description: `Maximum order amount is 1000.` | The issue is created. | |
| 2 | Open the issue. Find the **ChangeGuard** panel (the issue panel, or the app icon under the issue title). | The panel shows: `Story v1, first seen …`, the headline **Not yet approved** with the text "Click "Sign off this version" below…", a Role picker set to **QA**, and the **Sign off this version** button. On first open, a short tour appears; you may skip it. | |
| 3 | Edit the description to `Maximum order amount is 500.` and save. Wait about 5 seconds, then reload the page. | Panel line now says `Story v2, last changed …`. **This is the first tracked change: write down the time. Must be under 2:00.** | |
| 4 | In the panel, keep Role = QA and click **Sign off this version**. | Green message "QA sign-off recorded on v2." Headline becomes **Sign-offs current** (green), naming QA on v2. | |
| 5 | Edit the description again: `Maximum order amount is 250, except for premium users.` Save, wait about 5 s, reload. | Headline: **QA sign-off is stale** (amber or red), "QA approved v2; the story changed since: v2 → v3." The button now says **Re-approve current state**. The **What changed** tab shows 500 → 250 and the added condition. The sidebar glance shows the stale state. | |
| 6 | Open the project sidebar: **Apps → ChangeGuard** (the project page). | **Releases** tab: the stale table lists the issue with the QA role and its risk. There is no fix version on a fresh project, so the cards say "This project has no unreleased fix versions." That is expected. | |
| 7 | Project page → **Demo** tab → **Use demo data** → confirm. | The progress line counts up and ends with "Demo data is ready". It lists 3 issue keys: the limit story, the email story and the rounding story. A note says the tests are linked with "relates to" (no "Test" type on a fresh site). Open the limit story: QA sign-off stale on v3, 3 linked tests to retest. Back on the Demo tab, click **Simulate a push**. Then open the rounding story: QA sign-off stale because of the code, with commit `[simulated]`. | |

Stop the stopwatch after step 7. Record each step's time in the right-hand column.

## Also check (no stopwatch)

- [ ] In step 2, the panel text never suggests a status the site does not have. Since T-1604 it no longer names "QA Approved".
- [ ] Before step 3, the project page's stale table is empty and explains how to get a first stale sign-off (sign off, then edit, or use the Demo tab). It is not a blank table.
- [ ] Moving the issue to **In Progress** records a **Dev** sign-off in the panel. This is the only default status on a fresh site that ChangeGuard maps. Moving it to "Done" records nothing, by design. Do this on a separate issue, because a later edit also marks that Dev sign-off as stale.
- [ ] A user who is not a project admin sees "Only project admins can add demo data or simulate a push." on the Demo tab, and the panel works for them.
- [ ] **Draft test updates** opens Rovo if the site has Rovo. If not, it shows the prompt to copy. Either way, nothing breaks.
- [ ] Code connection tab: shows "Not connected yet" with the webhook steps. That is expected: no repository is set up on a fresh site.
- [ ] Optional: add a paragraph custom field named **Acceptance criteria** to the project's issue screen. Within a day, or straight away on a site with no stored detection yet, the field is found automatically. Editing it makes a new version.

## If something fails

1. Note the step number and what the panel or page showed.
2. Run `forge logs -e development --since 15m` and copy the lines that start with `ChangeGuard`.
3. Common causes:
   - Step 3 still shows v1 after reload. The issue trigger has not run yet. Wait 10 s and reload again. Opening the panel also catches up, so a second reload always shows v2.
   - The Demo stops part way. Click **Use demo data** again: it carries on where it stopped.
   - "ChangeGuard could not check this issue right now." The resolver failed. Check the logs.
4. Write the result (pass or fail, times, site type, team-managed or company-managed) in `docs/milestones.md` under Log. Then set T-1604 in `docs/features.md` to `[x]`, or to `[~]` with the reason.
