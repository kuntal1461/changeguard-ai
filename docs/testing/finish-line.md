# ChangeGuard: finish line for live testing (Dec 18, 2026)

This plan gets as many `[~]` tasks as possible to `[x]` today. It uses the development site (app 6.0.0 on Jira and Confluence) and the shortest set of runs.

- Site: `https://kuntal1461.atlassian.net`, project **PAY**. Bitbucket: `changeguard-demo/payment-service`.
- Demo keys on the site: **PAY-3** is the limit story (QA and Dev stale, tests PAY-4 to PAY-6, design doc "Payment limit design"). **PAY-7** is the email story that still says ₹1,00,000. **PAY-8** is the rounding story (simulated push, QA re-approved, now amber "check" after a design edit; tests PAY-9 and PAY-10). **PAY-2** has fix version 2.4 and a stale QA sign-off.
- Not available today: Rovo (not active on the site), Teamwork Graph (admin grant and data), and a second clean site.
- Rules: send one run at a time. A task moves to `[x]` only after its run returns PASS with the quoted on-screen text. Paste each result back to the lead, who records it in [features.md](../features.md) and the results table of [live-test-plan.md](live-test-plan.md). Never deploy to production. Never paste a token into Claude web or into a command line.

Expected text below comes from `src/shared/copy.ts`. Text such as "v…" or "N" depends on the data. Those parts only need to be reported.

---

## 1. Every `[~]` task: testable today?

There are 43 `[~]` tasks. "Yes" means it can be checked today without Rovo, Teamwork Graph data or a second site.

| Task | What | Testable today | Covered by |
| --- | --- | --- | --- |
| T-0110 | Lock `core/types.ts` after the teammate review | **User only.** There is no live check: the teammate must review and agree, and CI must pass. It can close today if the teammate does that. | U1 |
| T-0206 | Issue edit stored as a new version within 10 s | Yes | Run 1 |
| T-0405 | Code webhook: real push, bad token rejected | **Yes, needs terminal steps.** Caveat: its *Done when* still says "`forge eligibility` still reports Runs on Atlassian". ADR-0002 amendment 2 (BITBUCKET_TOKEN egress) and the dynamic `merge-qa-check` trigger already end that. The lead must record this scope change in milestones.md before marking `[x]`. | T1, T1b, T2, Run 9 |
| T-0408 | Teamwork Graph cross-check | **No.** Needs the org admin's graph scope grant and live graph data. | — |
| T-0503 | "Sign off this version" | Yes. Partial evidence already exists: "QA sign-off recorded on v1." on PAY-8 through Re-approve. | Run 1 |
| T-0504 | PR opened and merged events | Yes, needs terminal T2 and a Bitbucket PR | Run 9 |
| T-0506 | Epic change marks its children amber | Yes | Run 5 |
| T-0603 | "Not relevant here" on R9 | Yes | Run 2 |
| T-0702 | R15: PR merged against an older version | Yes, needs terminal T2 | Run 9 |
| T-0703 | Echoes in Jira and Confluence | Yes | Run 5 |
| T-0704 | JQL number forms (1,00,000 / 100000) | Yes. Afterwards the answer must be written into requirements.md. | Run 4 |
| T-0801 | Panel hides linked items the user cannot see | **Conditional.** Needs a second Jira account that cannot see one linked issue (a private project or an issue security level, which may need a paid plan). | U4 (optional) |
| T-0802 | Grey, green, red and amber headlines | Yes | Runs 1, 5 |
| T-0803 | Timeline matches the demo frames | Yes | Runs 3, 4 |
| T-0805 | Editor nudge, reason saved, shown in History | Yes. The committer nudge is not part of *Done when*. | Run 1 |
| T-0902 | Glance answers "is this approval valid?" in under 10 s | Yes. The tester is you or Claude web, so it is a proxy; T-1703 is the true new-tester check. | Runs 1, 4, 5 |
| T-0903 | High/Critical automatic comment, no duplicate | Yes | Run 6 |
| T-0904 | Ready-made filters, board quick filter | Yes. A quick filter needs a company-managed board, and the run has a fallback. | Run 4 |
| T-1001 | Retest tasks created once | Yes | Run 2 |
| T-1002 | Request re-approval comment | Yes | Runs 1, 2 |
| T-1003 | Re-approve, not material, undo | Yes | Run 3 |
| T-1004 | Draft test updates through Rovo | **No.** Needs Rovo. | — |
| T-1101 | Release readiness card | Yes | Runs 7, 8 |
| T-1102 | Stale table with filters | Yes | Run 7 |
| T-1103 | Project settings | Yes | Runs 6, 8 |
| T-1104 | Release gate validator | **Conditional.** The validator must be addable to the PAY Story workflow. The manifest allows company-managed and team-managed. | Run 8 |
| T-1105 | Audit history per issue | Yes | Runs 7, 8 |
| T-1106 | CSV export opens in a spreadsheet | Yes | Run 7 + T5 |
| T-1206 | Deployment drift (R17) | **No.** Needs Teamwork Graph and real deployment data. | — |
| T-1301 | Code connection card | Yes. The full "active" state appears after the real push. | Runs 7, 9 |
| T-1302 | Link suggestions, confirm and reject | Yes, needs terminal T2 | Run 9 |
| T-1303 | "Likely code areas" from the component map | **Conditional.** Needs the Components field in PAY, plus file lists from a valid BITBUCKET_TOKEN. Simulated pushes never teach the map. | Run 8 (prep), Run 9 |
| T-1304 | Bitbucket merge check companion app | **Conditional, user-authorized.** Needs registration and a development install of a second app, which counts as an install. | U3 (optional) |
| T-1401 | Eight shared operations | **Yes, locally.** *Done when* is "unit tests call all eight on fixtures". Run today on this branch: the 8 operation test files passed, 28 tests. | T6 |
| T-1402 | Eight Rovo actions | **No.** Needs Rovo. | — |
| T-1403 | Rovo agent "ChangeGuard" | **No.** Needs Rovo. | — |
| T-1404 | `rovo:mcp` tools | **No.** Needs Rovo/MCP admin enablement and an MCP client. | — |
| T-1501 | Owning teams from Teamwork Graph | **No.** Needs the graph grant and a team linked to the project. | — |
| T-1603 | Seed script on an empty site | **No.** Needs an empty site and classic API tokens (user). The Demo tab (T-1602, done) covers judges. | — |
| T-1604 | Fresh-site install under 2 minutes | **No.** Needs a second clean site and the user. | — |
| T-1702 | Marketplace listing and submission | **No.** The user does the external submission. | — |
| T-1704 | Demo video on YouTube | **No.** The user records and uploads it. | — |
| T-1705 | Devpost form | **No.** The user submits it (deadline Dec 22, 3:00 pm EST). | — |

---

## 2. The runs, in order

| Order | Run | Tasks | Needs |
| --- | --- | --- | --- |
| 1 | Run 1: fresh story lifecycle | T-0206, T-0503, T-0802, T-0805, T-0902, T-1002 (comment text) | browser |
| 2 | Run 2: PAY-3 rule feedback, retests, re-approval request | T-0603, T-1001, T-1002 | browser |
| 3 | Run 3: PAY-3 decisions and timeline | T-1003, T-0803 | browser |
| 4 | Run 4: code drift, JQL and filters | T-0704, T-0803, T-0902, T-0904 | browser |
| 5 | Run 5: echoes (Jira + Confluence) and epic propagation | T-0703, T-0506, T-0802, T-0902 | browser + Confluence |
| 6 | Run 6: settings and the automatic High/Critical comment | T-1103, T-0903 | browser |
| 7 | Run 7: project page, exports, code connection | T-1101, T-1102, T-1105, T-1106, T-1301 | browser + T5 |
| 8 | Run 8: release gate (+ prep for the push) | T-1104, T-1103, T-1101, T-1105 | browser, workflow admin |
| 9 | Terminal T1, T1b, T2, T3 | T-0405 | terminal (you) |
| 10 | Run 9: after the real push | T-0405, T-0504, T-0702, T-1301, T-1302, T-1303 | browser + Bitbucket |
| any | T6: local operation tests | T-1401 | terminal |

Every run starts with the same preamble, which is already in each block. Paste the whole block into Claude web.

### Run 1: fresh story lifecycle (T-0206, T-0503, T-0802, T-0805, T-0902, T-1002)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY). I am signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, and the exact on-screen text in quotes. Do not change anything the steps do not ask for. If a step fails, quote the exact message and continue if possible. The ChangeGuard panel is under the issue description (if missing, click the Apps button next to the issue title and choose ChangeGuard). The glance is the "ChangeGuard" row in the issue's right sidebar.

1. In PAY, create a Story with summary "CG live check A" and description "Refunds above ₹10,000 need a second approval." Open it and report its key (call it A).
2. Read the panel. Expected: top line "Story v1, first seen …"; headline "Not yet approved" with "No sign-offs yet. Click "Sign off this version" below to record one…". Glance lozenge "Not approved" with "No sign-offs yet."
3. In the panel set "Sign off as" to QA and click "Sign off this version". Expected: "QA sign-off recorded on v1." and the headline "Sign-offs current" (green, with a word and an icon). Glance: "Current" and "QA sign-off matches the current story and code."
4. Click "Sign off this version" again with QA. Expected: "You already signed off this version and code in that role."
5. Edit the description to "Refunds above ₹5,000 need a second approval." and save. Start counting seconds. Reload the issue every 3 seconds until the panel's top line changes. Expected: "Story v2, last changed …" within 10 seconds. Report the seconds.
6. Read the headline. Expected: "QA sign-off is stale" and "QA approved v1; the story changed since: v1 → v2." with a word and an icon, not just colour.
7. Without opening the panel, look only at the glance and answer "Is QA's approval on this issue still valid?" Time yourself. Expected: lozenge "Stale", line "QA approved v1; the story is now v2.", and you answer "No" in under 10 seconds. Report the seconds.
8. In the panel find the nudge. Expected: "Your edit invalidated QA's sign-off on v1. Notify QA?" with a field "Why did this change?". Type "Finance lowered the threshold" and click "Save reason". Expected: "Reason saved. It shows in History and in the note to approvers."
9. Open the History tab. Expected: an entry "Reason for v2: Finance lowered the threshold".
10. Click "Notify QA". Expected: a dialog "Add a comment to this issue?" with "ChangeGuard will add a comment as you that mentions QA and says what changed." Click "Add comment". Expected: "Comment added."
11. Scroll to the Jira comments and quote the new comment in full. Expected: written as me, an @mention of the QA approver, and the text "ChangeGuard: a sign-off on this issue is out of date. QA approved v1; the story is now v2. Reason given: Finance lowered the threshold." ending "Please review the changes in the ChangeGuard panel, then re-approve or mark the change as not material."
12. Click "Notify QA" and "Add comment" once more, if the button is still shown. Expected: "Approvers were already notified about this version and code." and no second comment.

At the end give a table: step, PASS/FAIL, quoted text, plus the key of A and the seconds from steps 5 and 7.
```

### Run 2: PAY-3 rule feedback, retests and re-approval request (T-0603, T-1001, T-1002)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, and the exact on-screen text in quotes (and every issue key created). Do not change anything the steps do not ask for.

1. Open https://kuntal1461.atlassian.net/browse/PAY-3. If "Fix versions" does not include 2.4, set it to 2.4 and save (adding a fix version counts as a story change; a new version is expected). Reload and quote the panel top line and the headline.
2. Open the panel's Risk tab. Quote "Risk N (Band)" and every rule line. Expected: a line "Fix version 2.4 is unreleased (+5)" with a "Not relevant here" button.
3. Click "Not relevant here" on that line. Expected: a dialog "Make this rule count less?" saying it will count a quarter less for every issue in this project. Click "Count it less". Expected: "R9 now counts less in this project (weight 0.75). The score is updated." Quote the new score (about 1 point lower).
4. Open the History tab. Expected: "R9 marked not relevant here; its weight in this project went from 1 to 0.75".
5. Click the button "Undo "R9 not relevant"". Expected: "R9 counts again (weight 1)." and the score is back to the step 2 value.
6. In "Next steps" click "Create retest tasks (3)". Expected: dialog "Create retest tasks?" saying ChangeGuard will create 3 Tasks as you, one for each affected test (PAY-4, PAY-5 and PAY-6), with "relates to" links to this story and the test. Click "Cancel". Confirm no new issue links appeared.
7. Click "Create retest tasks (3)" again, then "Create tasks". Expected: "Created PAY-…, PAY-… and PAY-…." Report the three keys.
8. Open one created task. Expected: summary "Retest PAY-4 for PAY-3 v…" (or PAY-5/PAY-6), a description saying PAY-3 changed after sign-off and ending "When the retest passes, re-approve the story in the ChangeGuard panel.", and "relates to" links to BOTH PAY-3 and the test issue. Go back to PAY-3.
9. Click "Create retest tasks" and "Create tasks" again (if shown). Expected: "Retest tasks already exist for this version and code: …" and the number of linked issues on PAY-3 is unchanged.
10. Open the History tab. Expected: an entry "Created retest tasks PAY-…, PAY-…, PAY-… for v… (PAY-4, PAY-5, PAY-6)".
11. In "Next steps" click "Request re-approval". Expected: dialog "Add a comment to this issue?" mentioning QA (and Dev if listed). Click "Add comment". Expected: "Comment added." or "Approvers were already notified about this version and code." Report which.
12. Quote the newest ChangeGuard comment on PAY-3 in full. Expected: it starts "ChangeGuard: a sign-off on this issue is out of date.", contains an @mention, "QA approved v2; the story is now v…", and ends "Please review the changes in the ChangeGuard panel, then re-approve or mark the change as not material."
13. Click "Request re-approval" and "Add comment" again. Expected: "Approvers were already notified about this version and code." and no new comment.

At the end give a table: step, PASS/FAIL, quoted text, and all keys created.
```

### Run 3: PAY-3 decisions and the requirement timeline (T-1003, T-0803)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, and the exact on-screen text in quotes. Take a screenshot of the panel in steps 1 and 9 if you can.

1. Open PAY-3. Describe the timeline above the headline from left to right: lanes "Story", "Sign-offs", "Code"; story versions v1, v2, v3 and later; a QA marker on v2; the part after QA drawn red with a text label ("stale" or "changed after sign-off"), not colour only. Quote the headline (expected "… sign-offs are stale" or "QA sign-off is stale").
2. Set "Sign off as" to QA and click "Re-approve current state". Expected: "QA sign-off recorded on v…" and QA no longer listed as stale in the headline (Dev may still be stale). Quote the headline.
3. Click "Undo re-approval". Expected: "Re-approval undone. The earlier sign-off is out of date again." and QA is stale again in the headline.
4. Click "Mark as not material". Expected: a dialog "Mark this change as not material?" with "Why does this change not matter?". Leave the reason empty and confirm. Expected: refused with "The decision was not saved. A reason is required; try again." or the confirm button is disabled.
5. Type "Only the wording changed for this check" and click "Mark as not material". Expected: "Marked as not material. The … sign-off(s) … current again." and the headline turns green "Sign-offs current".
6. Click "Undo "not material"". Expected: "Undone. The sign-off is out of date again." and the headline is red again ("… is stale"/"… are stale").
7. Open the History tab. Expected entries: "Undid the QA re-approval of v…; the earlier sign-off is out of date again", "… change on v… marked as not material: Only the wording changed for this check", and "Undid "not material" for …; the sign-off is out of date again".
8. Confirm the final state: headline red, "Next steps" shows "Request re-approval" and "Mark as not material" again.
9. Compare the timeline with this demo frame: "Story lane v1 → v2 (QA marker on v2) → v3 and later, the part after QA's marker drawn red with a text label." Say MATCH or list the differences.

At the end give a table: step, PASS/FAIL, quoted text.
```

### Run 4: code drift, JQL number forms and ready-made filters (T-0704, T-0803, T-0902, T-0904)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, the exact on-screen text in quotes and the issue keys returned. For JQL use Filters > Advanced issue search, switched to JQL.

1. Open the PAY project sidebar > ChangeGuard > Demo tab. Click "Simulate a push". Expected: "Sending the sample commit…", then "Recorded "PAY-8 … [simulated]" on PAY-8. Open it to see the code that changed after sign-off." and "Simulated pushes so far: N" goes up by 1.
2. Open PAY-8 and reload. Quote the whole headline area. Expected: "QA sign-off is stale" and "QA sign-off came before new code: 1 commit after sign-off (…), touching src/payment/…". Also quote any line about a design ("a linked design changed since…" is the expected wording; report it if it says "a parent item changed" instead).
3. Describe PAY-8's timeline. Expected: lanes "Story", "Sign-offs", "Code"; the QA marker; the new commit after it on the Code lane drawn red with a text label "stale" or "changed after sign-off". Compare with the demo frame "the code lane turns red after QA's marker" and say MATCH or list the differences.
4. Read the PAY-8 glance. Expected: lozenge "Stale" and "QA approved before 1 new commit (…)." Answer "Is QA's approval still valid?" from the glance alone and report the seconds (under 10).
5. Run JQL: project = PAY AND text ~ "1,00,000". Report the keys (is PAY-7 included?).
6. Run JQL: project = PAY AND text ~ "100000". Report the keys.
7. Run JQL: project = PAY AND text ~ "100,000". Report the keys.
8. Run JQL: project = PAY AND changeguardQaCodeStale = "true". Expected: PAY-8 is returned; PAY-3 is NOT (its QA sign-off is stale because of the story, not code). Report the keys.
9. Open PAY-8, scroll the panel to "Boards and filters". Expected: two entries "Stale approvals" and "Code changed after QA", each with its query and a "Save as filter" button; the second query contains changeguardQaCodeStale = "true". Quote both queries.
10. Click "Save as filter" on "Stale approvals". Expected: dialog "Save this filter?". Click "Save filter". Expected: "Saved "ChangeGuard: Stale approvals (PAY)". Find it under Filters in Jira." (or "Updated …" / "You already have …" if it existed). Then click it again. Expected: "You already have "ChangeGuard: Stale approvals (PAY)"."
11. Click "Save as filter" on "Code changed after QA", then "Save filter". Expected: "Saved "ChangeGuard: Code changed after QA (PAY)". …" or "Updated "ChangeGuard: Code changed after QA (PAY)". Your saved filter now checks QA approval."
12. Open Filters > View all filters > "ChangeGuard: Code changed after QA (PAY)". Expected: it lists PAY-8. Report the keys.
13. Board quick filter: open the PAY board > Board settings (or "…" > Configure board) > Quick filters. If available, add a quick filter "Stale approvals" with JQL changeguardStale = "true" and switch it on: only stale issues remain. If the PAY board has no Quick filters (team-managed), go to Boards > Create board > Kanban > "Board from an existing Saved Filter", pick "ChangeGuard: Stale approvals (PAY)", name it "CG stale board", then add the same quick filter there and use it. Report which path and the issues shown with the quick filter on.

At the end give a table: step, PASS/FAIL, quoted text and keys.
```

### Run 5: echoes in Jira and Confluence, and epic propagation (T-0703, T-0506, T-0802, T-0902)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY and Confluence), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, the exact on-screen text in quotes and every key you create.

1. In Confluence, open the space that holds the page "Payment limit design". Create a page titled "Payment limits spec" with the body "Maximum transaction amount is ₹1,00,000 per payment." and publish it.
2. In Jira PAY create a Story "CG echo check" with description "Maximum transaction amount is ₹1,00,000." Open it and report its key (E). In the ChangeGuard panel set "Sign off as" QA and click "Sign off this version". Expected: "QA sign-off recorded on v1."
3. Create an Epic "CG limits epic" with description "All payments are capped at ₹1,00,000." Report its key (EP). Open it; in its ChangeGuard panel sign off as QA ("Sign off this version"). Expected: "QA sign-off recorded on v1." (If the epic has no ChangeGuard panel, report it; then step 7 must wait until 10 minutes after creating the epic.)
4. Create a Story "CG epic child" with description "Show the cap on the payment page." and Parent = EP. Report its key (CH). In its panel sign off as QA. Expected: "Sign-offs current".
5. Wait 2 minutes (so Confluence indexes the new page).
6. Edit E's description to "Maximum transaction amount is ₹50,000." and save.
7. Edit EP's description to "All payments are capped at ₹50,000." and save.
8. Wait 1 minute, reload E, open the Echoes tab. Expected lines like "PAY-7 … still mentions 1,00,000" and "Payment limits spec still mentions 1,00,000". E itself is not listed. Quote every line.
9. Open E's Risk tab. Expected: a line like ""1,00,000" still appears in PAY-7 and Payment limits spec (+10)" (or +5). Quote it.
10. Open PAY-3 > Echoes tab. Expected: PAY-7 listed as still mentioning 1,00,000; PAY-3 not listed. Quote the lines.
11. Open CH and read the headline. Expected: amber "QA sign-off may be out of date" and "QA approved v1; a parent item changed since. Check whether it still applies."
12. Read CH's glance. Expected: lozenge "Check" and "QA approved v1; a parent item changed since. Check it still applies."
13. Open CH's History tab. Expected: an entry "QA sign-off may be out of date: epic EP changed (v2)" (with the real key).

At the end give a table: step, PASS/FAIL, quoted text, plus keys E, EP, CH.
```

### Run 6: settings and the automatic High/Critical comment (T-1103, T-0903)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a PAY project admin. Do each step in order. After every step report: step number, PASS or FAIL, and the exact on-screen text in quotes.

1. Open PAY-8, panel Risk tab. Quote "Risk N (Band)" and every rule line.
2. Go to PAY > Project settings > left sidebar under Apps > ChangeGuard. Expected: "ChangeGuard settings" with sections "Sign-off statuses", "Acceptance criteria field", "Rule weights", "Code paths", "Release gate", "Notifications" and a "Save settings" button. Quote the QA sign-off statuses value and the acceptance criteria choice. Change nothing yet.
3. Under "Rule weights" set "R1: A QA approval is now stale (either cause)" to 3 and click "Save settings". Expected: "Settings not saved. Fix the fields marked below." and "Each weight must be a number from 0 to 2." Set it back to 1.
4. Under "Code paths" > "High-risk paths" enter src/payment/** on its own line. Click "Save settings". Expected: "Settings saved." Reload the settings page: the path is still there.
5. Reload PAY-8 > Risk. Expected: a higher score than step 1 and a line "Touches high-risk path … (+10)". Quote it.
6. In settings > "Notifications" tick "Automatically notify stale approvers for High or Critical risk" and click "Save settings". Expected: "Settings saved."
7. Create a Story "CG notify check" with description "Refunds above ₹10,000 need a second approval." Report its key (N). In its panel sign off as QA. Expected: "QA sign-off recorded on v1."
8. Edit N's description to "Refunds above ₹5,000 need a second approval unless the customer is premium." Save. Wait 30 seconds and reload.
9. Read N's panel headline and Risk tab. Expected: "QA sign-off is stale" and "Risk N (High)" or "(Critical)". If the band is Medium, report it and stop here.
10. Read N's Jira comments. Expected: exactly ONE comment by the ChangeGuard app starting "ChangeGuard: a sign-off on this issue is out of date and the risk is High." (or Critical). Quote it.
11. Edit N's description again within a minute: add " Reviewed." at the end, save, wait 30 seconds, reload. Expected: still exactly one ChangeGuard comment.
12. In N's panel click "Notify QA" (in the nudge) or "Request re-approval", then "Add comment". Expected: "Approvers were already notified about this version and code." and no new comment.
13. Back in settings untick "Automatically notify stale approvers for High or Critical risk" and click "Save settings". Expected: "Settings saved."

At the end give a table: step, PASS/FAIL, quoted text, plus key N and the scores from steps 1, 5 and 9.
```

### Run 7: project page, exports and code connection (T-1101, T-1102, T-1105, T-1106, T-1301)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY) and Bitbucket (workspace changeguard-demo, repository payment-service), signed in as admin. Do each step in order. After every step report: step number, PASS or FAIL, and the exact on-screen text in quotes. Never copy or report the token part of any webhook URL; write <hidden> instead.

1. Open the PAY project sidebar > ChangeGuard. Expected tabs "Releases", "Code connection", "Exports", "Demo". On Releases, under "Release readiness", quote the whole card for 2.4: a headline like "Release 2.4: N stale approvals (N requirement…), …", "N issues affected", "By role: QA …", "By risk: …".
2. Quote the release gate line. Expected: "Release gate off. A project admin can switch it on in the ChangeGuard settings."
3. Find the table "Issues with stale sign-offs". Expected columns: Issue, Stale sign-offs, What changed, Risk, Last change, Reason given, Assignee. List every row (key, stale sign-offs, what changed, risk). Expected: PAY-3 ("story"), PAY-8 ("code"), PAY-2 and the stale stories made today. Check the card counts in step 1 match the 2.4 rows.
4. Set "Fix version" to 2.4 and report the rows. Then "Risk" to High, then "What changed" to code, then "Role" to QA; report the rows after each. A combination with no rows must show "No issue matches these filters." Reset every filter to "Any".
5. Click the PAY-3 key in its row. Expected: PAY-3 opens. Go back.
6. Click "History" on the PAY-3 row. Expected: a dialog "PAY-3 history" with entries labelled "Story change", "Sign-off", "Out of date", "Not material", "Follow-up", and lines such as "Reason given: Compliance asked for a lower cap", "Created retest tasks …", "R9 marked not relevant here…". Quote 5 entries. Click "Close".
7. Open the Exports tab. Under "Audit export" click "Build CSV" without choosing a version. Expected: "Choose a fix version first."
8. Choose Fix version 2.4 and click "Build CSV". Expected: "N rows for 2.4. Copy the text below into a file named changeguard-audit-2.4.csv and open it in a spreadsheet." Quote the first 3 lines. The first line must be: Issue,Summary,Status,Fix versions,Role,Signed off by (account id),Signed off at,How,Story version approved,Current story version,Code approved,Sign-off state,What changed,Not material reason,Latest change reason,Risk score,Risk band
9. Check the PAY-3 rows: Role QA, "Story version approved" 2, "Sign-off state" stale. Then tell me to copy the CSV block to my clipboard and wait for me to say "done" (I open it in a spreadsheet myself).
10. Open the "Code connection" tab. Quote the status line (one of "Connected: repositories sent changes to ChangeGuard in the last 7 days.", "No repository has sent changes to ChangeGuard in the last 7 days." or "Not connected yet. …"), the repository table rows, and the share line "N% of recent commits name an issue (x of y). Target: 90%." if shown.
11. Under "Set up a repository" confirm the label "Webhook address (add the URL token at the end)" and that the address ends "?token=<URL token>" (the real token is never shown). Report the Bitbucket steps text.
12. In Bitbucket open https://bitbucket.org/changeguard-demo/payment-service/admin/webhooks. Report whether a webhook titled ChangeGuard exists, whether it is active, and its triggers (not its URL).

At the end give a table: step, PASS/FAIL, quoted text.
```

**T5 (terminal, at Run 7 step 9):** after you copy the CSV block, run this and check that it opens with one column per header and that cells containing commas (such as "₹1,00,000") stay in one cell:

```bash
pbpaste > ~/Desktop/changeguard-audit-2.4.csv && open ~/Desktop/changeguard-audit-2.4.csv
```

### Run 8: release gate, and preparation for the push (T-1104, T-1103, T-1101, T-1105)

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY), signed in as a site and PAY admin. Do each step in order. After every step report: step number, PASS or FAIL, and the exact on-screen text in quotes. Ask me before deleting anything in a workflow.

1. Report whether PAY is team-managed or company-managed (sidebar footer or Project settings > Details). Open PAY-3: quote the headline and the Risk band (expected High or Critical).
2. Open the workflow for Story (team-managed: Project settings > Issue types > Story > Edit workflow; company-managed: Project settings > Workflows > edit). If there is no "Ready for Release" status, add it and allow a transition into it from any status. Report the status name you will use (call it TARGET). If you cannot add a status, use "Done" as TARGET.
3. On the transition into TARGET add a rule/validator: choose "ChangeGuard release gate" ("Blocks the transition while a High or Critical sign-off is stale…"). Save or publish the workflow. Report whether the option was offered.
4. Go to PAY > Project settings > Apps > ChangeGuard > "Release gate": tick "Block moving an issue on while High or Critical sign-offs are stale", set "Status the gate protects" to TARGET, tick "Let project admins override the gate with a reason". Click "Save settings". Expected: "Settings saved." (If it says "Enter a status that exists in this project’s workflow (under 100 characters).", quote it.)
5. Open PAY > ChangeGuard > Releases. Expected: "Release gate on: moving an issue to "TARGET" is blocked while a High or Critical sign-off is stale." and the PAY-3 row shows "Blocks release".
6. Move PAY-3 to TARGET. Expected: the move is blocked with a message starting "ChangeGuard: QA sign-off covers v2…, but the requirement is now v…. Re-approve or dismiss first." and ending "A project admin can allow it, with a reason, on the ChangeGuard project page." The status does not change. Quote it.
7. On the Releases tab click "Allow release anyway" on the PAY-3 row. Expected: dialog "Allow this issue past the release gate?" with "Reason (required)". Click "Allow release" with the reason empty. Expected: "Enter a reason of up to 500 characters." or the button is disabled.
8. Enter "Demo override: release manager accepted the risk" and click "Allow release". Expected: "Override recorded. The issue can now move past the release gate." and the row shows "Override given".
9. Move PAY-3 to TARGET again. Expected: it succeeds. Then click "History" on the PAY-3 row. Expected: a "Gate override" entry "Release gate override on v… for stale … sign-off(s). Reason: Demo override: release manager accepted the risk". Then move PAY-3 back to its previous status.
10. In ChangeGuard settings untick "Let project admins override the gate with a reason" and save ("Settings saved."). Reload the Releases tab. Expected: the PAY-3 row shows "Blocks release" again, not "Override given", and the 2.4 card counts PAY-3 as stale.
11. Preparation for the next run: on PAY-3 set Components to "Payments" (create the component if Jira offers it; report if PAY has no Components field).
12. Open PAY-8. Set "Sign off as" QA and click "Re-approve current state". Expected: "QA sign-off recorded on v…" and the headline "Sign-offs current". Report the time.

At the end give a table: step, PASS/FAIL, quoted text, plus TARGET and the project type.
```

### Run 9: after the real push (T-0405, T-0504, T-0702, T-1301, T-1302, T-1303)

Do terminal steps T1, T1b, T2 and T3 (below) first. Note the time when T2's first push finishes.

```text
You are testing a Jira app called ChangeGuard on https://kuntal1461.atlassian.net (Jira project PAY) and Bitbucket (workspace changeguard-demo, repository payment-service), signed in as admin of both. Do each step in order. After every step report: step number, PASS or FAIL, the exact on-screen text in quotes and times where asked. Never copy or report any token.

Preconditions: real commits were just pushed: branch PAY-8-rounding ("PAY-8 Refactor limit rounding ₹ (live)"), branch tidy-rounding (two commits "Round limit checks to two decimals: tidy" and "…: tidy 2", no issue key), branch PAY-3-limit-check ("PAY-3 Enforce the payment limit"). Push time: <I will tell you>.

1. Open PAY-8 > Code tab. Expected: the commit "PAY-8 Refactor limit rounding ₹ (live)" from changeguard-demo/payment-service, marked "material", file src/payment/Rounding.java (NOT "files not known (counts as material)"). Report how many seconds after the push it appeared (expected under 60).
2. Read PAY-8's headline and timeline. Expected: "QA sign-off is stale" and "QA sign-off came before new code: 1 commit after sign-off (…), touching src/payment/Rounding.java."; the commit drawn red after the QA marker on the Code lane.
3. In Bitbucket open payment-service > Pull requests > Create pull request from PAY-3-limit-check into the main branch, title "PAY-3 Enforce the payment limit". Create it and report its number (#N).
4. Open PAY-3 > Code tab (reload). Expected: under "Linked pull requests" "PR #N PAY-3 Enforce the payment limit (open)" and an event "opened PR #N".
5. Edit PAY-3's description: change "₹50,000" to "₹40,000". Save. The panel shows a new story version.
6. In Bitbucket merge PR #N.
7. Reload PAY-3 > Code tab. Expected: an event "merged PR #N" and "PR #N PAY-3 Enforce the payment limit (merged)".
8. PAY-3 > Impact tab. Expected: under "Code files" a line starting "Review:" naming LimitValidator.java, listed first. Risk tab: a line "PR #N was merged while the requirement was at v…; it is now v… (+15)". Quote both.
9. Edit PAY-3's description back to "₹50,000" and save (cleanup).
10. Open PAY > ChangeGuard > Code connection. Expected: "Connected: repositories sent changes to ChangeGuard in the last 7 days."; a row for payment-service, Host "Bitbucket", "Last change received" within the last minutes, "active"; the share line "N% of recent commits name an issue (x of y). Target: 90%."
11. Under "Commits and pull requests without an issue key" quote the suggestions. Expected: "… Round limit checks to two decimals: tidy" suggesting PAY-8 with "High confidence"/"Medium confidence"/"Low confidence" and "Why: …".
12. On one suggestion click "Not this issue". Expected: "ChangeGuard will not suggest PAY-8 for this change again." On the other click "Confirm link", then confirm in "Link to PAY-8?". Expected: "Linked to PAY-8."
13. Open PAY-8. Expected: a new web link to the Bitbucket commit in the issue links, and the Code tab lists that commit. Reload Code connection: the rejected suggestion does not come back.
14. Create a Story "CG code area check" with description "Check the limit rounding." and Components = Payments (no code linked). Open its Impact tab. Expected: "Likely code areas" with "No code is linked to this issue yet. These areas usually change with its components: worth a check." and an area like "payment-service/src/payment/". Report the key and the lines.

At the end give a table: step, PASS/FAIL, quoted text, times and keys.
```

---

## 3. Terminal-only steps

Run these on your Mac. Every secret is read with a hidden `read -s` prompt (zsh form: nothing shows while you paste; press Enter). Never paste a token into a command line or into Claude web. These commands touch the **development** environment only.

### T1: set `BITBUCKET_TOKEN` again and deploy to development

First create a Bitbucket **repository access token** for payment-service: Repository settings > Access tokens > Create, scope **Repositories: Read** only. Copy it.

```bash
cd "/Users/kuntalmaity/Desktop/ChangeGuardAI "
forge variables list -e development          # names only; confirm WEBHOOK_URL_TOKEN and BITBUCKET_TOKEN exist

read -s "BB_TOKEN?Paste the Bitbucket repository access token: "; echo
forge variables set --encrypt -e development BITBUCKET_TOKEN "$BB_TOKEN"
unset BB_TOKEN

# Only if WEBHOOK_URL_TOKEN is missing, or you no longer know its value (needed for T1b's 202 check):
# read -s "URL_TOKEN?Paste a new long random URL token: "; echo
# forge variables set --encrypt -e development WEBHOOK_URL_TOKEN "$URL_TOKEN"
# unset URL_TOKEN
# Then edit the Bitbucket webhook so its URL ends with ?token=<that token>.

npm run check
forge deploy -e development                  # variables take effect on deploy; no install --upgrade needed
```

### T1b: the webhook rejects bad calls (T-0405)

```bash
cd "/Users/kuntalmaity/Desktop/ChangeGuardAI "
forge webtrigger -e development              # pick kuntal1461.atlassian.net, Jira, code-webhook; copy the URL it prints
                                             # (if it asks for a subcommand, see: forge webtrigger --help)
read -s "WT_URL?Paste the web trigger URL (without ?token=): "; echo
read -s "URL_TOKEN?Paste the WEBHOOK_URL_TOKEN value: "; echo
curl -s -o /dev/null -w "no token: %{http_code}\n"    -X POST -H 'Content-Type: application/json' -d '{}' "$WT_URL"
curl -s -o /dev/null -w "wrong token: %{http_code}\n" -X POST -H 'Content-Type: application/json' -d '{}' "$WT_URL?token=wrong"
curl -s -o /dev/null -w "right token, no event: %{http_code}\n" -X POST -H 'Content-Type: application/json' -d '{}' "$WT_URL?token=$URL_TOKEN"
unset WT_URL URL_TOKEN
```

Expected output: `no token: 401`, `wrong token: 401`, `right token, no event: 202`. The last call records nothing, because the body names no sender. Paste only these three lines back as evidence.

### T2: real pushes naming PAY-8 and PAY-3, plus two commits without a key

Git asks for your Bitbucket credentials with its own hidden prompt. Do Run 8 step 12 (PAY-8 re-approved, green) **before** this.

```bash
mkdir -p ~/cg-live && cd ~/cg-live
[ -d payment-service ] || git clone https://bitbucket.org/changeguard-demo/payment-service.git
cd payment-service
git fetch origin
MAIN=$(git remote show origin | sed -n 's/.*HEAD branch: //p')
git checkout "$MAIN" && git pull

# 1. Code drift on the rounding story, non-ASCII message (Run 9 steps 1-2)
git checkout -b PAY-8-rounding
mkdir -p src/payment
echo "// live check $(date -u +%FT%TZ): refactor limit rounding" >> src/payment/Rounding.java
git add src/payment/Rounding.java
git commit -m "PAY-8 Refactor limit rounding ₹ (live)"
git push -u origin PAY-8-rounding
date                                          # tell Claude web this push time

# 2. Two commits with no issue key, for link suggestions (Run 9 steps 11-13)
git checkout "$MAIN"
git checkout -b tidy-rounding
echo "// tidy $(date -u +%FT%TZ)" >> src/payment/Rounding.java
git add src/payment/Rounding.java
git commit -m "Round limit checks to two decimals: tidy"
echo "// tidy 2 $(date -u +%FT%TZ)" >> src/payment/Rounding.java
git add src/payment/Rounding.java
git commit -m "Round limit checks to two decimals: tidy 2"
git push -u origin tidy-rounding

# 3. A branch for the pull request on the limit story (Run 9 steps 3-8)
git checkout "$MAIN"
git checkout -b PAY-3-limit-check
echo "// live check $(date -u +%FT%TZ): enforce the limit" >> src/payment/LimitValidator.java
git add src/payment/LimitValidator.java
git commit -m "PAY-3 Enforce the payment limit"
git push -u origin PAY-3-limit-check
```

### T3: check the logs

```bash
cd "/Users/kuntalmaity/Desktop/ChangeGuardAI "
forge logs -e development --since 15m | grep -iE "webhook|PAY-8|PAY-3|BITBUCKET|error|warn" | tail -60
```

Look for these lines: "ChangeGuard webhook (bitbucket push): PAY-8", the same for PAY-3, and "rejected a call with a missing or wrong signature or token" twice (from T1b). There must be no "BITBUCKET_TOKEN is not a valid access token" and no errors. Paste the matching lines back, with any token removed.

### T6: local evidence for T-1401 (the eight operations)

```bash
cd "/Users/kuntalmaity/Desktop/ChangeGuardAI "
npx vitest run src/operations/get-change-impact.test.ts src/operations/list-stale-approvals.test.ts \
  src/operations/get-requirement-history.test.ts src/operations/get-code-activity.test.ts \
  src/operations/get-retest-plan.test.ts src/operations/find-echoes.test.ts \
  src/operations/draft-test-updates.test.ts src/operations/create-remediation-tasks.test.ts
```

Already run on Dec 18 from the finish-line branch (commit b082f74): **8 test files passed, 28 tests**. That meets T-1401's *Done when*.

### User-only items (not browser runs)

- **U1 (T-0110):** your teammate reviews `src/core/types.ts` and says they agree, in writing (a PR approval or a message you forward). CI on `main` must be green. Then it closes.
- **U2 (Rovo, unblocks T-1004, T-1402, T-1403; T-1404 also needs MCP enablement and a client):** activate Rovo on kuntal1461.atlassian.net in Atlassian Administration. Only you can decide this. It is the largest single gain: up to +4 tasks.
- **U3 (T-1304):** register and install the Bitbucket companion app on development only, following [companion/bitbucket/README.md](../../companion/bitbucket/README.md). This is an install, so it waits for your explicit yes.
- **U4 (T-0801):** a second Jira account with PAY access that cannot see one issue linked to PAY-3 (for example a linked issue in a private project). Open PAY-3 as that user. Expected: the issue is missing from Impact, and the panel says "1 linked item not shown because you do not have access."
- **Not today:** T-0408, T-1206 and T-1501 (Teamwork Graph grant and data), T-1502 (connector design), T-1603 and T-1604 (an empty or second clean site), T-1701 (production deploy, distribution link, second site), T-1702, T-1704 and T-1705 (external submissions, yours), T-1703 (5 new people).

---

## 4. The arithmetic

There are 88 real tasks (the T-0203 template line in the legend is excluded): 41 `[x]`, 43 `[~]`, 3 `[ ]` (T-1502, T-1701, T-1703) and 1 `[-]` (T-0406). 80% of 88 is 70.4, so **71 tasks must be `[x]`**, which is 30 more than today.

| If… | Tasks to `[x]` | Total `[x]` | Share of 88 |
| --- | --- | --- | --- |
| Today | — | 41 | 46.6% |
| Runs 1–8 pass (browser only) | 21: T-0206, T-0503, T-0506, T-0603, T-0703, T-0704, T-0802, T-0803, T-0805, T-0902, T-0903, T-0904, T-1001, T-1002, T-1003, T-1101, T-1102, T-1103, T-1104, T-1105, T-1106 | 62 | 70.5% |
| + T6 (local tests, already passed) | 1: T-1401 | 63 | 71.6% |
| + T1–T3 and Run 9 pass | 5: T-0405 (after the eligibility clause is amended), T-0504, T-0702, T-1301, T-1302 | 68 | 77.3% |
| + T-1303 (if PAY has Components) | 1 | 69 | **78.4%** |
| + U1, the teammate agrees on types.ts | 1: T-0110 | 70 | 79.5% |
| + any one of: U2 Rovo (+3 or +4), U3 companion (+1), U4 second user (+1) | 1 to 4 | 71–74 | **80.7%–84.1%** |

- **What all runs alone give:** 69 of 88 = 78.4%. That is just short of 80%.
- **To reach 80% you need one more user action from U1 to U4**, in addition to the runs. The best value is U2 (Rovo): with T-1004, T-1402 and T-1403 it gives 73 of 88 = 83.0%, and 74 = 84.1% with T-1404. Without Rovo, U1 plus U3 or U4 gives 71 of 88 = 80.7%.
- If you count the dropped T-0406 as settled (denominator 87), 69 + T-0110 = 70 of 87 = 80.5%.
- **Risks to the count:** T-1104 depends on whether the workflow editor offers the ChangeGuard validator. T-1303 depends on the Components field and on file lists from a valid BITBUCKET_TOKEN. T-0405 depends on the lead recording that "Runs on Atlassian" no longer applies (ADR-0002 amendment 2). If all three fail, the runs give 66 of 88 = 75.0%.
- **Blocked whatever you do today:**
  - Rovo: T-1004, T-1402, T-1403, T-1404.
  - Teamwork Graph grant and data: T-0408, T-1206, T-1501.
  - Connector design: T-1502.
  - Second or empty site: T-1603, T-1604, and the second-site part of T-1701.
  - Your own steps: T-1701 production deploy and distribution link; T-1702, T-1704 and T-1705 external submissions; T-1703 usability test with 5 people.
