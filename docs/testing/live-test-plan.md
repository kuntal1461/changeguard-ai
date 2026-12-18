# ChangeGuard: live test plan (development site)

Live checks for every task marked `[~]` in [features.md](../features.md), run on the real development site with real Jira and Bitbucket data. Written Dec 18, 2026 against app 4.5.x, with follow-up checks for development version 6.0.0. Jira and Confluence development installations were upgraded to the new major version with user approval.

- Site: `https://kuntal1461.atlassian.net`, Jira project **PAY**
- Bitbucket: workspace `changeguard-demo`, repository `payment-service`
- Who runs it: you, by pasting one **run** at a time into Claude web (a browser agent signed in as you, a PAY project admin)
- Never on the production environment. The original runs target the existing development install. New modules require a development deploy and, if Forge requests it, an install upgrade before their live checks.

## How to use this plan

1. Do the runs in order. Runs 1–17 need only the browser. Run 18 needs the terminal steps in [Needs a terminal step first](#needs-a-terminal-step-first).
2. Run 1 creates the demo issues. Write down the three keys it reports and replace these placeholders before pasting later runs:
   - `{LIMIT}`: the story "Implement payment transaction limit"
   - `{EMAIL}`: the story "Show the transaction limit in the confirmation email"
   - `{ROUND}`: the story "Round limit checks to two decimals"
3. Paste a whole run (from "Run N" to the end of its step table) into Claude web. Each run already asks for a per-step report.
4. Copy the pass/fail results into the [results table](#results) at the end.

Where to find each ChangeGuard surface (used in every run):

| Surface | Where it is |
| --- | --- |
| Issue panel | Open the issue. The **ChangeGuard** panel sits under the description. If it is missing, click the **Apps** button (or the "•••" quick-add) in the issue toolbar and choose **ChangeGuard**. |
| Glance | Issue view, right sidebar: a **ChangeGuard** row with a lozenge (Stale, Check, Current or Not approved). |
| Project page | PAY project sidebar: **ChangeGuard** (sometimes under **Apps**). Tabs: **Releases**, **Code connection**, **Exports**, **Demo**. |
| Settings | PAY > **Project settings** > left sidebar under **Apps**: **ChangeGuard** ("ChangeGuard settings"). |

---

## Run 1: Demo data (T-1602)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY). I am signed in as a PAY project admin. Do each step in order. After every step, report: step number, PASS or FAIL, and exactly what you saw on screen (quote the text). Do not change anything that the steps do not ask for. If a step fails, take note of the exact message and continue with the next step if possible.

Preconditions: none.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Open `https://kuntal1461.atlassian.net/jira/software/projects/PAY` (or the PAY project from the project list). In the project sidebar click **ChangeGuard**. | A page titled ChangeGuard loads with tabs **Releases**, **Code connection**, **Exports**, **Demo**. No error banner. | T-1101 |
| 2 | Click the **Demo** tab. | Heading "Try ChangeGuard with demo data", an intro about the ₹1,00,000 → ₹50,000 limit, a note that demo issues carry the label `changeguard-demo`, and a **Use demo data** button. | T-1602 |
| 3 | Click **Use demo data**. | A dialog "Add demo issues to this project?" says ChangeGuard will create 8 issues in PAY as you, with **Add demo data** and **Cancel**. | T-1602 |
| 4 | Click **Cancel**. | The dialog closes; nothing is created (no progress message). | T-1602 |
| 5 | Click **Use demo data** again, then **Add demo data**. Wait up to 2 minutes; do not reload. | "Adding demo data…" with "N of M steps done"; possibly "Still adding demo data. Carrying on where it stopped…"; it ends with "Demo data is ready." | T-1602 |
| 6 | Read the result lines. | Three lines: "{key}: the limit changed after QA approved it…", "{key}: still mentions the old ₹1,00,000 limit.", "{key}: QA approved the rounding code…", each with an **Open {key}** link. Report all three issue keys and which line each belongs to. | T-1602 |
| 7 | Report whether the note "This site has no "Test" issue type or test link type…" is shown. | Either is fine; just report it. | T-1602 |
| 8 | Click **Use demo data** and **Add demo data** a second time. | Finishes quickly with "Demo data is ready." and the same three keys. No new issues. | T-1602 (idempotent) |
| 9 | Open Jira search (Filters > Advanced issue search, JQL mode) and run `project = PAY AND labels = changeguard-demo ORDER BY created ASC`. | Exactly 8 issues: the limit story, 3 issues titled "Test: AC-…", the confirmation-email story, the rounding story and 2 issues titled "Test: Rounding: …". Report the count and keys. | T-1602 |
| 10 | Open the limit story from step 6. Read its description and the issue links. | Description: "Maximum transaction amount is ₹50,000. Premium customers are exempt." Three linked "Test: AC-…" issues. | T-1602 |

---

## Run 2: Simulate a push (T-1602)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, and exactly what you saw (quote the text). Do not change anything the steps do not ask for.

Preconditions: Run 1 passed. Rounding story key: {ROUND}.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Open the PAY project > **ChangeGuard** > **Demo** tab. | "Demo data is ready." plus a **Simulate a push** section with a **Simulate a push** button and "Simulated pushes so far: N". | T-1602 |
| 2 | Before pushing, open `{ROUND}` in a new tab and read the ChangeGuard panel headline. | "Sign-offs current" (green, with a word and an icon), QA listed. Report the exact headline text. | T-0802 |
| 3 | Back on the Demo tab, click **Simulate a push**. | "Sending the sample commit…", then `Recorded "…[simulated]…" on {ROUND}. Open it to see the code that changed after sign-off.` The counter goes up by 1. | T-1602 |
| 4 | Click **Simulate a push** again. | Either a second commit is recorded (counter +1) or "That sample commit was already recorded." Report which. | T-1602 |
| 5 | Reload `{ROUND}` and read the panel headline. | Red/amber "QA sign-off is stale" with a cause like "QA sign-off came before new code: 1 commit after sign-off (…), touching src/payment/…". | T-0802, T-0803 |
| 6 | Look at the timeline above the headline. | Lanes "Story", "Sign-offs", "Code". The new commit after the QA marker is drawn red and labelled "changed after sign-off" or "stale" in text, not colour only. | T-0803, T-0807 |
| 7 | Click the **Code** tab. | "Linked pull requests" and/or "Commits and pull request events" list the simulated commit from repository demo/payment-service, marked "material", with files under src/payment/. | T-0804 |
| 8 | Open the right sidebar's **ChangeGuard** glance on `{ROUND}`. | Lozenge "Stale" and a line like "QA approved before 1 new commit (…)." | T-0902 |

---

## Run 3: Issue panel on the limit story (T-0801 to T-0804, T-0806, T-0807)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, and exactly what you saw (quote the text). Do not click any button that changes Jira unless a step asks for it.

Preconditions: Run 1 passed. Limit story key: {LIMIT}.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Open `https://kuntal1461.atlassian.net/browse/{LIMIT}` and find the **ChangeGuard** panel. | It loads within a few seconds ("Checking this issue…" then content). No "could not check" error. | T-0801 |
| 2 | If a "New to ChangeGuard?" tour shows, click **Next** through every step ("Step 1 of 4" … "Step 4 of 4"), then **Done**. | Four steps, last one about Tab/Enter/Escape. After Done the tour disappears and a **Show the tour again** button is shown at the bottom. | T-0807 |
| 3 | Read the line at the top of the panel. | "Story v3, last changed …" (v3 or later). | T-0801 |
| 4 | Read the headline under the timeline. | "QA sign-off is stale" and "QA approved v2; the story changed since: v2 → v3. Reason given: Compliance asked for a lower cap." Shown with a word and an icon, not just colour. | T-0802, T-0807 |
| 5 | Look at the timeline. | Story lane shows v1, v2, v3; a QA marker on v2; the run after QA is drawn red with a text label. | T-0803 |
| 6 | Report which tab is open by default and the note under **View as**. | A note like "Opened on Impact for QA, based on your sign-offs. Every tab is still available." | T-0806 |
| 7 | Click each tab in turn: **What changed**, **Code**, **Impact**, **Echoes**, **Risk**, **History**. For each, report the first lines. | What changed: "Changes from v2 to v3", **Before**/**After** text and "Numbers changed: …" naming 1,00,000 and 50,000. Code: "No commits or pull requests linked to this issue yet." Impact: "Retest: …" lines for the three Test issues. Echoes: the email story "still mentions …1,00,000" (may take a minute after Run 1). Risk: "Risk N (High)" or similar with rule lines like "A QA approval is now stale (either cause) (+25)". History: version entries and "Reason for v3: Compliance asked for a lower cap". | T-0804 |
| 8 | On **What changed**, change the **From** picker to v1 and **To** to v3. | The Before/After text updates to compare v1 with v3. Picking the same version for both shows "These two versions have the same tracked text." or a prompt to pick two versions. | T-0804 |
| 9 | On any list longer than 5 items, check for "Show N more". | Lists over 5 items collapse with "Show N more" / "Show less". Report if no list was long enough. | T-0804 |
| 10 | Open the **View as** picker. Choose **Developer**. | Confirmation "The panel now opens in the Developer view for you." The panel switches to the **Code** tab. | T-0806 |
| 11 | Choose **Release manager** in **View as**. | A "Release readiness for the whole project" link to the ChangeGuard project page appears. | T-0806 |
| 12 | Set **View as** back to **Automatic (…)**. | "The panel now picks your view from your own sign-offs, edits and commits." | T-0806 |
| 13 | Keyboard only: click once in the panel heading, then use Tab / Shift+Tab to reach the tabs, arrow keys to switch tabs, Enter to press **Show the tour again**, and Escape to close it. | Every control is reachable and visibly focused; arrow keys move between tabs; Escape closes the tour. Report anything you could not reach. | T-0807 |
| 14 | Switch Jira to dark mode (profile picture > Theme > Dark), reload `{LIMIT}`, and look at the panel. Then switch back to Light. | Text is readable, no white boxes or invisible text; status colours still have words. | T-0807 |

---

## Run 4: Tracking edits, sign-off button and the editor nudge (T-0206, T-0503, T-0802, T-0805)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, what you saw (quote the text) and, where asked, how many seconds it took.

Preconditions: none (this run creates its own issue).
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | In PAY, create a **Story** with summary "CG live check" and description "Refunds above ₹10,000 need a second approval." Open it. | Issue created; report its key (call it `{CHECK}`). | — |
| 2 | Read the ChangeGuard panel. | "Story v1, first seen …" and the grey headline "Not yet approved" with "No sign-offs yet. Click "Sign off this version" below…". Glance lozenge: "Not approved". | T-0802, T-0902 |
| 3 | Edit the description to "Refunds above ₹20,000 need a second approval." Save. Start a timer, reload the issue every 3 seconds until the panel's top line changes. | Within 10 seconds the top line changes (either "Story v2…" or "Story v1, last changed … · 2 quick saves merged", because edits by one person within 10 minutes merge). Report the text and the seconds. | T-0206 |
| 4 | In the panel, find **Sign off as**, pick **QA**, and click **Sign off this version**. | "QA sign-off recorded on v…" and the headline turns green "Sign-offs current". | T-0503 |
| 5 | Click **Sign off this version** again with **QA**. | "You already signed off this version and code in that role." | T-0503 |
| 6 | Edit the description to "Refunds above ₹5,000 need a second approval." Save and reload. | Headline "QA sign-off is stale". A nudge: "Your edit invalidated QA's sign-off on v…. Notify QA?" with a **Why did this change?** field. | T-0805, T-0802 |
| 7 | Type "Finance lowered the threshold" in **Why did this change?** and click **Save reason**. | "Reason saved. It shows in History and in the note to approvers." | T-0805 |
| 8 | Open the **History** tab. | An entry "Reason for v…: Finance lowered the threshold". | T-0805 |
| 9 | Click **Notify QA** in the nudge. | Dialog "Add a comment to this issue?" with **Add comment** and **Cancel**. | T-0805 |
| 10 | Click **Add comment**. Then scroll to the Jira comments. | "Comment added." A comment by you starting "ChangeGuard: a sign-off on this issue is out of date." with the version change and "Reason given: Finance lowered the threshold." | T-0805 |
| 11 | Click **Notify QA** / **Add comment** once more (if the button is still shown). | "Approvers were already notified about this version and code." No second comment. | T-0805 |
| 12 | Click **Re-approve current state** (QA). | Headline back to "Sign-offs current". | T-0503, T-1003 |

---

## Run 5: Project page, Releases tab (T-1101, T-1102, T-1105)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, and what you saw (quote the text).

Preconditions: Runs 1–2 passed. Keys: {LIMIT}, {EMAIL}, {ROUND}.
Note: adding a fix version counts as a story change, so the stories may move to a new version (v4 for {LIMIT}). That is expected.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | In PAY open **Releases** (project sidebar). If there is no unreleased version **2.4**, create it (Name: 2.4, Release date: Dec 31, 2026). Do not release it. | Version 2.4 exists and is unreleased. | setup |
| 2 | Set **Fix versions = 2.4** on `{LIMIT}`, `{EMAIL}` and `{ROUND}` (edit each issue). | Each shows Fix versions 2.4. | setup |
| 3 | Open PAY > **ChangeGuard** > **Releases** tab. | Heading "Release readiness" and a card for 2.4: "Release 2.4: N stale approvals (… requirement, … code), …" with "N issues affected", "By role: QA …" and "By risk: …". Quote the card. | T-1101 |
| 4 | Read the release gate line on the page. | "Release gate off. A project admin can switch it on in the ChangeGuard settings." (or "Release gate on…" if already on). | T-1101 |
| 5 | Find the table "Issues with stale sign-offs". | Rows for `{LIMIT}` and `{ROUND}` with columns Issue, Stale sign-offs, What changed, Risk, Last change, Reason given, Assignee. `{LIMIT}` What changed "story", `{ROUND}` "code" (and maybe "story"). | T-1102 |
| 6 | Set the **Fix version** filter to 2.4, then **Risk** to High, then **What changed** to code, then **Role** to QA. Report the rows after each. Reset all to **Any**. | Rows narrow as expected; an impossible combination shows "No issue matches these filters." | T-1102 |
| 7 | Click the issue key in a row. | It opens that issue. Go back. | T-1102 |
| 8 | Click **History** on the `{LIMIT}` row. | A dialog "{LIMIT} history" with entries such as "Story change", "Sign-off", "Out of date", and the reason "Compliance asked for a lower cap". **Close** closes it. | T-1105 |

---

## Run 6: Settings (T-1103)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, and what you saw (quote the text).

Preconditions: Run 2 passed. Rounding story key: {ROUND}.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Open `{ROUND}` and note the panel's **Risk** tab score ("Risk N (Band)"). | Report the number and band. | starting score for step 6 |
| 2 | Go to PAY > **Project settings**, left sidebar under Apps: **ChangeGuard**. | "ChangeGuard settings" with sections Sign-off statuses, Acceptance criteria field, Rule weights, Code paths, Release gate, and **Save settings**. | T-1103 |
| 3 | In **Sign-off statuses**, read **QA sign-off statuses**. | Contains "QA Approved". Do not change it. | T-1103 |
| 4 | In **Code paths** > **High-risk paths**, enter `src/payment/**` on its own line. Click **Save settings**. | "Settings saved." | T-1103 |
| 5 | Enter `3` as the weight of any rule and click **Save settings**. Then set it back to `1` and save. | First save fails with "Settings not saved. Fix the fields marked below." and "Each weight must be a number from 0 to 2."; second save shows "Settings saved." | T-1103 |
| 6 | Reload `{ROUND}` and open **Risk**. | Score higher than step 1, with a line "That code change touches a high-risk path (+10)". | T-1103 (R14) |
| 7 | Back in settings, **Release gate**: tick "Block moving an issue on while High or Critical sign-offs are stale", set **Status the gate protects** to `Ready for Release`, tick "Let project admins override the gate with a reason". **Save settings**. | "Settings saved." | T-1103, T-1104 |
| 8 | Open PAY > **ChangeGuard** > **Releases**. | "Release gate on: moving an issue to "Ready for Release" is blocked while a High or Critical sign-off is stale." | T-1103 |

---

## Run 7: Release gate on a workflow transition (T-1104)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a site and PAY admin. Do each step in order. After every step report: step number, PASS or FAIL, and what you saw (quote the text). Ask me before deleting anything in the workflow.

Preconditions: Run 6 passed (gate on, target status "Ready for Release"). Limit story key: {LIMIT}; its Risk band is High or Critical.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Find out whether PAY is company-managed or team-managed (Project settings > Details, or the sidebar footer "You're in a team-managed/company-managed project"). | Report which. | setup |
| 2 | Open the PAY workflow for Story. Team-managed: Project settings > Issue types > Story > **Edit workflow**. Company-managed: Project settings > Workflows > edit the workflow. If there is no **Ready for Release** status, add it and allow a transition into it from any status. | The workflow has a "Ready for Release" status reachable from the current status of `{LIMIT}`. | setup |
| 3 | Select the transition into **Ready for Release**. Add a rule / validator: choose **ChangeGuard release gate** ("Blocks the transition while a High or Critical sign-off is stale…"). Save / publish the workflow. | The validator is listed on that transition and the workflow is saved. | T-1104 |
| 4 | Open `{LIMIT}` and confirm the panel headline says a sign-off is stale and the Risk band is High or Critical. | Report headline and band. | T-1104 |
| 5 | Move `{LIMIT}` to **Ready for Release**. | The move is blocked with a message like "ChangeGuard: QA sign-off covers v2…, but the requirement is now v…. Re-approve or dismiss first. A project admin can allow it, with a reason, on the ChangeGuard project page." The status does not change. Quote it. | T-1104 |
| 6 | Open PAY > **ChangeGuard** > **Releases**. On the `{LIMIT}` row find "Blocks release" and click **Allow release anyway**. | Dialog "Allow this issue past the release gate?" with **Reason (required)**. | T-1104 |
| 7 | Click **Allow release** with the reason empty. | It refuses: "Enter a reason of up to 500 characters." (or the button stays disabled). | T-1104 |
| 8 | Enter "Demo override: release manager accepted the risk" and click **Allow release**. | "Override recorded. The issue can now move past the release gate." The row shows "Override given". | T-1104 |
| 9 | Move `{LIMIT}` to **Ready for Release** again. | The move now succeeds. | T-1104 |
| 10 | Open **History** for `{LIMIT}` on the project page. | A "Gate override" entry with your reason. | T-1104, T-1105 |
| 11 | Move `{LIMIT}` back to its previous status (e.g. In Progress / In QA) so later runs start from the same place. | Status reverted. | cleanup |

---

## Run 8: Glance (T-0902)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY). Do each step in order. After every step report: step number, PASS or FAIL, what you saw (quote the text) and how many seconds it took you to answer the question in step 2 from the sidebar alone.

Preconditions: Runs 1–2 passed. Keys: {LIMIT}, {EMAIL}, {ROUND}; the "CG live check" issue from Run 4 is {CHECK}.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Open `{LIMIT}`. In the right sidebar find the **ChangeGuard** row. Expand it if needed. | Lozenge "Stale" and a line "QA approved v2; the story is now v…". Possibly "Risk N (Band)". | T-0902 |
| 2 | Without opening the panel, answer: "Is QA's approval on this issue still valid?" Time yourself. | Answer "No" within 10 seconds from the sidebar alone. | T-0902 |
| 3 | Open `{ROUND}` and read the glance. | "Stale" and "QA approved before N new commit(s) (…)." | T-0902 |
| 4 | Open `{EMAIL}` and read the glance. | "Not approved" and "No sign-offs yet." | T-0902 |
| 5 | Open `{CHECK}` and read the glance. | "Current" and "QA sign-off matches the current story and code." | T-0902 |
| 6 | Check that each cause line is one short line (under about 90 characters). | Yes for all four. | T-0902 |

---

## Run 9: JQL searches and ready-made filters (T-0901, T-0904)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, the issue keys returned and any error text.

Preconditions: Runs 1–2 passed. Keys: {LIMIT}, {ROUND}. Use Filters > Advanced issue search, switched to JQL.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Run `project = PAY AND issue.property[changeguard].stale = "true"` | Returns `{LIMIT}` and `{ROUND}` (and any other stale PAY issues). | T-0901 |
| 2 | Run `project = PAY AND changeguardStale = "true" ORDER BY changeguardRisk DESC` | Same issues, highest risk first. | T-0901, T-0904 |
| 3 | Run `project = PAY AND issue.property[changeguard].drift = "code"` | Returns `{ROUND}`. | T-0901 |
| 4 | Run `project = PAY AND issue.property[changeguard].drift = "requirement"` | Returns `{LIMIT}`. | T-0901 |
| 5 | Run `project = PAY AND issue.property[changeguard].band in ("High", "Critical")` | Returns the High/Critical stale issues. | T-0901 |
| 6 | Run `project = PAY AND issue.property[changeguard].risk >= 60` | Returns the same set as step 5. | T-0901 |
| 7 | Open `{LIMIT}`, scroll the ChangeGuard panel to **Boards and filters**. | Two entries, "Stale approvals" and "Code changed after QA", each with its JQL shown and a **Save as filter** button. The QA query uses `changeguardQaCodeStale = "true"`. Open any older tracked test issues after the upgrade to refresh their index. A story with stale QA code approval matches; a story with only Product/UAT code drift does not. | T-0904 |
| 8 | Click **Save as filter** on "Stale approvals", then **Save filter** in the dialog "Save this filter?". | "Saved "ChangeGuard: Stale approvals (PAY)". Find it under Filters in Jira." | T-0904 |
| 9 | Click **Save as filter** / **Save filter** on "Stale approvals" again. | "You already have "ChangeGuard: Stale approvals (PAY)"." | T-0904 |
| 10 | Open Filters > View all filters, open "ChangeGuard: Stale approvals (PAY)". | It lists the same issues as step 2. | T-0904 |
| 11 | Company-managed board only: Board settings > Quick filters > add "Stale approvals" with the JQL from step 7 (without `project = PAY AND` and the `ORDER BY`). Use it on the board. Team-managed board: report that custom quick filters are not available and skip. | Only stale issues show when the quick filter is on. | T-0904 |

---

## Run 10: Retest tasks (T-1001)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, and what you saw (quote the text and every issue key created).

Preconditions: Run 1 passed. Limit story key: {LIMIT}; its QA sign-off is stale.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Open `{LIMIT}`, find **Next steps** in the ChangeGuard panel. | Buttons including **Create retest tasks (3)**, **Request re-approval**, **Mark as not material**, **Draft test updates**. | T-1001 |
| 2 | Click **Create retest tasks (3)**. | Dialog "Create retest tasks?" saying ChangeGuard will create 3 Tasks as you, one for each affected test, linked with "relates to". **Create tasks** and **Cancel**. | T-1001 |
| 3 | Click **Cancel**. Check the issue links. | Nothing new is created. | T-1001 |
| 4 | Click **Create retest tasks (3)** then **Create tasks**. | "Created PAY-…, PAY-… and PAY-…." Report the keys. | T-1001 |
| 5 | Open one created task. | Summary "Retest {test key} for {LIMIT} v…", description saying the story changed after sign-off, linked to `{LIMIT}` with "relates to". | T-1001 |
| 6 | Back on `{LIMIT}`, click **Create retest tasks** / **Create tasks** again. | "Retest tasks already exist for this version and code: …". No new tasks (check the link list count). | T-1001 |
| 7 | Open the **History** tab. | An entry "Created retest tasks … for v…". | T-1001, T-1105 |

---

## Run 11: Notify comment / request re-approval (T-1002)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, and what you saw (quote the comment text).

Preconditions: Run 10 passed. Limit story key: {LIMIT}.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Open `{LIMIT}`, panel **Next steps**, click **Request re-approval**. | Dialog "Add a comment to this issue?" mentioning QA. | T-1002 |
| 2 | Click **Add comment**. | "Comment added." (or "Approvers were already notified about this version and code." if a nudge already posted one; report which). | T-1002 |
| 3 | Read the newest Jira comment. | Written as you. Starts "ChangeGuard: a sign-off on this issue is out of date." mentions the QA approver (an @mention), says "QA approved v2; the story is now v…", includes "Reason given: Compliance asked for a lower cap." and ends "Please review the changes in the ChangeGuard panel, then re-approve or mark the change as not material." | T-1002 |
| 4 | Click **Request re-approval** / **Add comment** again. | "Approvers were already notified about this version and code." No second comment. | T-1002 |

---

## Run 12: "Not relevant here", re-approve, not material and undo (T-0603, T-1003)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, and what you saw (quote the text and the scores).

Preconditions: Run 5 passed (fix version 2.4 on {LIMIT}, so rule R9 fires). Limit story key: {LIMIT}.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Open `{LIMIT}`, **Risk** tab. Report the score and every rule line. | Includes "Fix version is unreleased (+5)". | T-0603 |
| 2 | Click **Not relevant here** next to "Fix version is unreleased". | Dialog "Make this rule count less?" saying it counts a quarter less for every issue in this project. **Count it less**. | T-0603 |
| 3 | Click **Count it less**. | "… now counts less in this project (weight 0.75). The score is updated." The score dropped by about 1. | T-0603 |
| 4 | Open **History**. | Entry "… marked not relevant here; its weight in this project went from 1 to 0.75". | T-0603 |
| 5 | Click the undo button `Undo "… not relevant"`. | "… counts again (weight 1)." Score back to step 1. | T-0603 |
| 6 | Headline check: it says "QA sign-off is stale" (red). Click **Re-approve current state** (QA). | Headline turns green "Sign-offs current". | T-1003 |
| 7 | Click **Undo re-approval**. | "Re-approval undone. The earlier sign-off is out of date again." Headline red again. | T-1003 |
| 8 | Click **Mark as not material**, leave the reason empty and confirm. | Refused: "The decision was not saved. A reason is required; try again." (or the confirm button is disabled). | T-1003 |
| 9 | Enter "Only the wording changed for this check" in **Why does this change not matter?** and click **Mark as not material**. | "Marked as not material. The QA sign-off is current again." Headline green. | T-1003 |
| 10 | Click `Undo "not material"`. | "Undone. The sign-off is out of date again." Headline red. | T-1003 |
| 11 | Open **History**. | Entries for the re-approval and its undo, and "QA change on v… marked as not material: Only the wording changed for this check" and its undo. | T-1003, T-1105 |

---

## Run 13: Echoes and the number-format question (T-0703, T-0704, T-1004 fallback)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, and the issue keys or text you saw.

Preconditions: Run 1 passed. Keys: {LIMIT}, {EMAIL}.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Open `{LIMIT}`, **Echoes** tab. | "{EMAIL} … still mentions 1,00,000" (or 100000). `{LIMIT}` itself is not listed. | T-0703 |
| 2 | Open **Risk**. | Includes "A removed value still appears elsewhere (…) (+5)". | T-0703 (R11) |
| 3 | In Jira advanced search run `project = PAY AND text ~ "1,00,000"`. | Report the keys returned (does it include `{EMAIL}`?). | T-0704 |
| 4 | Run `project = PAY AND text ~ "100000"`. | Report the keys. | T-0704 |
| 5 | Run `project = PAY AND text ~ "\"1,00,000\""` (phrase). | Report the keys. | T-0704 |
| 6 | Create a story "Limit banner" with description "Banner text: maximum ₹1,00,000 per payment." Then edit `{LIMIT}` description to add a word at the end (e.g. "Premium customers are exempt. Reviewed.") and save. Wait 1 minute and reload `{LIMIT}`. | Echoes tab still lists `{EMAIL}`; report whether "Limit banner" appears (it should only if the new version removed a value: expected **not** listed, because this edit removed no number). | T-0703 |
| 7 | Click **Draft test updates** in **Next steps**. | Rovo is not on this site, so expect "Rovo chat could not open here. Open Rovo chat, pick the ChangeGuard agent and paste this request:" with a prepared request "Draft updated test cases for {LIMIT}: …". Report what happened. | T-1004 (fallback only) |

Record the answers to steps 3–5 in [requirements.md](../requirements.md) under T-0704 afterwards.

---

## Run 14: Epic propagation (T-0506)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, and what you saw (quote the text).

Preconditions: none (this run creates its own epic and story).
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Create an **Epic** "CG payments limits epic" with description "All payments are capped at ₹1,00,000." Report its key `{EPIC}`. | Created. | setup |
| 2 | Create a **Story** "CG epic child" with description "Show the cap on the payment page." Set its parent (Epic) to `{EPIC}`. Report its key `{CHILD}`. | Created with parent `{EPIC}`. | setup |
| 3 | Open `{CHILD}`, ChangeGuard panel: **Sign off as** QA, **Sign off this version**. | "Sign-offs current". | setup |
| 4 | Wait 10 minutes (so the epic edit is not merged into its first save), then edit `{EPIC}` description to "All payments are capped at ₹50,000." Save. | Saved. | T-0506 |
| 5 | Wait 30 seconds, open `{CHILD}` and read the panel headline. | Amber "QA sign-off may be out of date" with "QA approved v1; a parent item changed since. Check whether it still applies." | T-0506 |
| 6 | Read the glance on `{CHILD}`. | Lozenge "Check" and "…a parent item changed since. Check it still applies." | T-0506, T-0902 |
| 7 | Open **History** on `{CHILD}`. | An entry "QA sign-off may be out of date: epic {EPIC} changed (v…)". | T-0506 |

---

## Run 15: Code connection (T-1301, T-1302)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY) and Bitbucket (workspace changeguard-demo, repository payment-service), signed in as admin of both. Do each step in order. After every step report: step number, PASS or FAIL, and what you saw (quote the text). Never copy or report the token part of any webhook URL; replace it with <hidden>.

Preconditions: Run 2 passed. For steps 5–8, the terminal steps T1–T2 must be done first; if not, do steps 1–4 only.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Open PAY > **ChangeGuard** > **Code connection** tab. | Heading "Code connection". One of: "Connected: repositories sent changes to ChangeGuard in the last 7 days.", "No repository has sent changes…" or "Not connected yet…". Report which. | T-1301 |
| 2 | Read the repository table. | Columns Repository, Host, Last change received, Recent commits, Name an issue. Report the rows (demo/payment-service from Simulate a push may show). | T-1301 |
| 3 | Read the share line and "Set up a repository". | "N% of recent commits name an issue (x of y). Target: 90%." and a "Webhook address (add the URL token at the end)" ending `?token=<URL token>`, plus Bitbucket and GitHub steps. The token itself is never shown. | T-1301 |
| 4 | In Bitbucket open `https://bitbucket.org/changeguard-demo/payment-service/admin/webhooks` (Repository settings > Webhooks). | A webhook titled ChangeGuard exists, active, with triggers Repository push and Pull request created/updated/merged/declined. Report its triggers (not the URL). If it is missing, stop and report. | T-1301, T-0405 |
| 5 | (after T2) Reload the **Code connection** tab. | payment-service (Bitbucket) shows "Last change received" within the last minutes, status active. | T-1301 |
| 6 | (after T2) Find "Commits and pull requests without an issue key". | The commit "Round limit checks to two decimals: tidy" shows with a suggested issue `{ROUND}`, a confidence ("High/Medium/Low confidence") and "Why: …". | T-1302 |
| 7 | (after T2) Click **Not this issue** on one suggestion if there are two; on the other click **Confirm link**, then confirm in "Link to {ROUND}?". | Reject: "ChangeGuard will not suggest … for this change again." Confirm: "Linked to {ROUND}." | T-1302 |
| 8 | (after T2) Open `{ROUND}`. | A new web link to the Bitbucket commit in the issue's links; the **Code** tab lists that commit. Reload the Code connection tab: the rejected suggestion does not come back. | T-1302 |

---

## Run 16: Exports, sign-off pack and release notes (T-1106, T-1204, T-1205)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, and what you saw (quote the first 3 lines of any text block).

Preconditions: Run 5 passed (fix version 2.4 on the demo stories).
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Open PAY > **ChangeGuard** > **Exports** tab. | Sections "Audit export", "Release sign-off pack", "Release notes draft". | T-1106, T-1204, T-1205 |
| 2 | Under **Audit export**, click **Build CSV** with no version chosen. | "Choose a fix version first." | T-1106 |
| 3 | Pick **Fix version** 2.4 and click **Build CSV**. | "N rows for 2.4. Copy the text below into a file named changeguard-audit-2.4.csv…" and a text block whose first line is the header "Issue,Summary,Status,Fix versions,Role,…,Risk band". One row per sign-off; issues without a sign-off get one row. | T-1106 |
| 4 | Check the `{LIMIT}` rows. | Role QA, Story version approved 2, Current story version 3 or later, Sign-off state "stale", Latest change reason "Compliance asked for a lower cap". | T-1106 |
| 5 | Copy the CSV into a new Google Sheet (File > Import > paste, or paste then Data > Split text to columns). | One column per header, no broken rows (cells with commas such as "₹1,00,000" stay in one cell). | T-1106 |
| 6 | Under **Release sign-off pack**, pick 2.4 and click **Build sign-off pack**. | "N issues in 2.4. Copy the text below into a file named changeguard-signoffs-2.4.csv…" Header starts "Issue,Summary,Status,Ready for release,…". `{LIMIT}` has Ready for release "no". | T-1204 |
| 7 | Under **Release notes draft**, pick 2.4 and click **Draft release notes**. | An editable box "Draft (edit before publishing)" starting "Release 2.4", lines "{key} {summary} (story v…)", "- v3: Compliance asked for a lower cap", and a "Check before publishing" section listing stale sign-offs. | T-1205 |
| 8 | Add the line "Reviewed by QA lead." to the draft and click **Get final text**. | "Final text. Copy it into your release page or announcement; ChangeGuard posts nothing." The final text includes your added line. | T-1205 |
| 9 | Check Jira: no new comments, pages or issues were created by steps 1–8. | Nothing written. | T-1204 |

---

## Run 17: Second look at the whole demo story (T-0803 demo frames, T-0802)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY). Do each step in order. After every step report: step number, PASS or FAIL, and describe the screen. Take a screenshot of each panel if you can.

Preconditions: Runs 1–16 done. Keys: {LIMIT}, {ROUND}.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Open `{LIMIT}`. Describe the timeline from left to right. | v1 → dev start → v2 → QA marker on v2 → v3 (and later versions), the part after QA drawn red with a text label. | T-0803 |
| 2 | Open `{ROUND}`. Describe the timeline. | v1 with a QA marker after the approved commits; the later commit(s) on the Code lane drawn red with a text label. | T-0803 |
| 3 | On both issues, read all panel text and list any word a non-developer would not understand (technical or internal terms). | Plain language throughout: "the version QA approved", "the code QA tested", "changed after sign-off". Report any jargon found. | T-0802, FR-48 |

---

## Run 18: After a real push (T-0405, T-0504, T-0702)

Do [T1 and T2](#needs-a-terminal-step-first) first.

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY) and Bitbucket (workspace changeguard-demo, repository payment-service), signed in as admin of both. Do each step in order. After every step report: step number, PASS or FAIL, what you saw (quote the text) and the time between the action and the result where asked.

Preconditions: terminal steps T1 and T2 done (a real commit was pushed on branch {ROUND}-rounding and on branch {LIMIT}-limit-check). Keys: {LIMIT}, {ROUND}.
```

| # | Action | Expected result | Verifies |
| --- | --- | --- | --- |
| 1 | Open `{ROUND}` and the **Code** tab. | The real commit "{ROUND} Refactor limit rounding (live)" from changeguard-demo/payment-service, marked material, files src/payment/Rounding.java. Report how long after the push it appeared (under 1 minute expected). | T-0405 |
| 2 | Read the headline and the timeline's Code lane. | "QA sign-off is stale" naming the real commit; the commit drawn red after the QA marker. | T-0405 |
| 3 | In Bitbucket, open payment-service > **Pull requests** > **Create pull request** from `{LIMIT}-limit-check` to the main branch, title "{LIMIT} Enforce the payment limit". Create it. | PR created; report its number `#N`. | T-0504 |
| 4 | Open `{LIMIT}` > **Code** tab. | "Linked pull requests" shows "PR #N {LIMIT} Enforce the payment limit (open)" and an event "opened PR #N". | T-0504 |
| 5 | Edit `{LIMIT}` description: change "₹50,000" to "₹40,000". Save. | Saved; panel shows a new story version. | T-0702 setup |
| 6 | In Bitbucket, **Merge** PR #N. | PR merged. | T-0504 |
| 7 | Reload `{LIMIT}` > **Code** tab, then **Impact** tab. | Code: "merged PR #N" event, PR state merged. Impact: under "Code files", "Review: src/payment/LimitValidator.java" listed first. **Risk** tab: "Merged implementation was built against an older requirement (+15)". | T-0504, T-0702 |
| 8 | Change `{LIMIT}` description back to "₹50,000" so later demos match the script. | Saved. | cleanup |

---

## Needs a terminal step first

Run these on your Mac. They never print a secret: every secret is read with a hidden `read -s` prompt (nothing shows while you type or paste; press Enter at the end).

### T1: set `BITBUCKET_TOKEN` again and deploy

`BITBUCKET_TOKEN` holds the wrong text (agent log, Dec 17). Create a Bitbucket **repository access token** for payment-service first: Bitbucket > payment-service > Repository settings > Access tokens > Create, scope **Repositories: Read** only. Copy it.

```bash
cd "/Users/kuntalmaity/Desktop/ChangeGuardAI "
forge variables list -e development          # names only; check WEBHOOK_URL_TOKEN and WEBHOOK_SECRET exist

read -s "BB_TOKEN?Paste the Bitbucket repository access token: "; echo
forge variables set --encrypt -e development BITBUCKET_TOKEN "$BB_TOKEN"
unset BB_TOKEN

# Only if forge variables list did not show WEBHOOK_URL_TOKEN:
# read -s "URL_TOKEN?Paste a new long random URL token: "; echo
# forge variables set --encrypt -e development WEBHOOK_URL_TOKEN "$URL_TOKEN"
# unset URL_TOKEN
# (then update the Bitbucket webhook URL to end with ?token=<that token>)

npm test && npm run typecheck && forge lint
forge deploy -e development                  # variables take effect on deploy; no install --upgrade needed
```

(`read -s "VAR?prompt"` is the zsh form. In bash use `read -s -p "prompt" VAR`.)

### T1b (optional): an unsigned call is rejected (T-0405)

```bash
cd "/Users/kuntalmaity/Desktop/ChangeGuardAI "
forge webtrigger -e development              # pick kuntal1461.atlassian.net, Jira, code-webhook; it prints the URL
read -s "WT_URL?Paste the web trigger URL (without ?token=): "; echo
curl -s -o /dev/null -w "no token: %{http_code}\n" -X POST -H 'Content-Type: application/json' -d '{}' "$WT_URL"
curl -s -o /dev/null -w "wrong token: %{http_code}\n" -X POST -H 'Content-Type: application/json' -d '{}' "$WT_URL?token=wrong"
unset WT_URL
```

Expected: `no token: 401` and `wrong token: 401`.

### T2: a real push to Bitbucket naming an issue key

Replace `{ROUND}` and `{LIMIT}` with the keys from Run 1. Git asks for your Bitbucket credentials with its own hidden prompt (use your Bitbucket API token / app password, never type it into the command).

```bash
mkdir -p ~/cg-live && cd ~/cg-live
git clone https://bitbucket.org/changeguard-demo/payment-service.git
cd payment-service
MAIN=$(git symbolic-ref --short HEAD 2>/dev/null || echo main)

# 1. Code drift on the rounding story (Run 18 steps 1-2)
git checkout -b {ROUND}-rounding
mkdir -p src/payment
echo "// live check $(date -u +%FT%TZ): refactor limit rounding" >> src/payment/Rounding.java
git add src/payment/Rounding.java
git commit -m "{ROUND} Refactor limit rounding (live)"
git push -u origin {ROUND}-rounding

# 2. A commit with no issue key, for link suggestions (Run 15 steps 6-8)
echo "// tidy $(date -u +%FT%TZ)" >> src/payment/Rounding.java
git add src/payment/Rounding.java
git commit -m "Round limit checks to two decimals: tidy"
git push

# 3. A branch for the pull request on the limit story (Run 18 steps 3-7)
git checkout "$MAIN"
git checkout -b {LIMIT}-limit-check
echo "// live check $(date -u +%FT%TZ): enforce the limit" >> src/payment/LimitValidator.java
git add src/payment/LimitValidator.java
git commit -m "{LIMIT} Enforce the payment limit"
git push -u origin {LIMIT}-limit-check
```

Note: commit 2 sits on the `{ROUND}-rounding` branch, so the branch name already names the issue and it may be linked directly instead of suggested. If Run 15 step 6 shows no suggestion, push the same commit on a branch without a key (`git checkout -b tidy-rounding && git commit --allow-empty -m "Round limit checks to two decimals: tidy 2" && git push -u origin tidy-rounding`).

### T3: check the logs

```bash
cd "/Users/kuntalmaity/Desktop/ChangeGuardAI "
forge logs -e development --since 15m | grep -iE "codeWebhook|code-webhook|record|BITBUCKET|error|warn" | tail -50
```

Look for: the delivery accepted (202), the commit linked to `{ROUND}`, file lists fetched (no "BITBUCKET_TOKEN is not a valid access token"), and no errors. If a delivery shows "files not known (counts as material)" in the Code tab, the token is still wrong.

---

## Blocked until the user decides

- **Rovo agent, actions and MCP (T-1004 full check, T-1402, T-1403, T-1404):** Rovo is not active on the site. Unblocked by activating Rovo on kuntal1461.atlassian.net (Atlassian Administration > Apps / Rovo), then asking the ChangeGuard agent "Is release 2.4 ready?"; for MCP, enable the server for the installation in admin after development deploy. The Jan 5 metadata block remains commented because Forge CLI 16.2.0 still rejects it in local schema validation; recheck a compatible release.
- **Confluence design docs and Confluence echoes (T-1201 to T-1203, Confluence part of T-0703 and T-1204):** the design and echo code is merged with `read:page:confluence` and `search:confluence`. Design sign-off drift was observed on Dec 18; remaining checks require the current app installation and QA sign-off, Confluence page edit, and echo search.
- **Teamwork Graph (T-0408, T-1206, T-1501):** read integration is merged with scopes and tested locally. The organization administrator must enable the graph scopes on the development installation. Check a project-linked team and real development/deployment artifacts. T-1502 publishing remains pending the connector ACL and deletion synchronization design.

Not covered by these runs (also need a decision or a second person):

- **T-0801 access filter:** needs a second Jira user who cannot see one linked issue (issue security level or a restricted project).
- **T-0903 auto-comment for High/Critical:** after updated development deploy, an admin can enable Notifications in ChangeGuard project settings. Sign off a disposable story as QA, make a high-risk material edit, and check that exactly one comment appears; repeat the same event and verify no duplicate. Disable the setting after the test if desired.
- **T-0805 committer nudge:** needs the Bitbucket account linked to your Atlassian account on commits.
- **T-1303 likely code areas:** needs an issue with components and no linked code, sharing a component with issues that have linked commits; try after Run 18 if time allows.

---

## Additional checks for the Dec 18 implementation

- **Retest links (T-1001):** after a confirmed retest task creation, open a new Task. It must relate to both the stale story and its affected Test. Retry creation and confirm the same task keys are returned.
- **Gate override (T-1101/T-1104):** save the enabled gate settings against an actual workflow status. Override a stale high-risk issue with a reason, verify readiness shows the override, then land a new material commit. The existing override must cease to cover the issue. Re-override, disable overrides in project settings, and verify the issue becomes a blocker again.
- **Bitbucket companion (T-1304):** follow the development-only registration and live checks in [the companion README](../../companion/bitbucket/README.md).
- **First live check for this work session:** create a disposable PAY story with `Refunds above ₹10,000 need a second approval.` Sign off as QA in ChangeGuard, change ₹10,000 to ₹5,000, save and reload. Report the key, update time, stale status, and screenshot or exact error. Complete this before moving to the next check.

---

## Results

Fill in after each run. "Run" is the run number; several tasks are checked in more than one run.

| Task | Run(s) | Pass / fail | Notes |
| --- | --- | --- | --- |
| T-0206 issue edits stored within 10 s | 4 | | |
| T-0405 code webhook (real push, unsigned rejected) | 15, 18, T1b | | |
| T-0503 Sign off this version | 4 | | |
| T-0504 PR opened / merged | 18 | | |
| T-0506 epic propagation | 14 | | |
| T-0603 Not relevant here | 12 | | |
| T-0702 R15 merged on older version | 18 | | |
| T-0703 echoes | 3, 13 | | |
| T-0704 JQL number forms | 13 | | |
| T-0801 panel data (access filter: not covered) | 3 | | |
| T-0802 headlines | 2, 3, 4, 17 | | |
| T-0803 timeline | 2, 3, 17 | | |
| T-0804 six tabs | 2, 3 | | |
| T-0805 editor nudge, reason, Notify QA | 4 | | |
| T-0806 View as | 3 | | |
| T-0807 accessibility, tour, dark mode | 3 | | |
| T-0901 JQL property search | 9 | | |
| T-0902 glance | 2, 8, 14 | | |
| T-0904 ready-made filters | 9 | | |
| T-1001 retest tasks | 10 | | |
| T-1002 request re-approval | 11 | | |
| T-1003 re-approve / not material / undo | 4, 12 | | |
| T-1004 Draft test updates (fallback only) | 13 | | |
| T-1101 release readiness cards | 1, 5 | | |
| T-1102 stale table and filters | 5 | | |
| T-1103 settings | 6 | | |
| T-1104 release gate | 7 | | |
| T-1105 audit history | 5, 7, 10, 12 | | |
| T-1106 CSV export | 16 | | |
| T-1204 release sign-off pack | 16 | | |
| T-1205 release notes draft | 16 | | |
| T-1301 code connection card | 15 | | |
| T-1302 link suggestions | 15 | | |
| T-1602 Use demo data, Simulate a push | 1, 2 | | |
