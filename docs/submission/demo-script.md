# T-1704 Demo video script (target 4:40, hard limit under 5:00)

Follows the PRD script (requirements.md §8) on the seeded PAY demo data. Updated Dec 18, 2026 for what is built: echoes (Jira issues only), the project page **Demo** tab ("Use demo data", "Simulate a push"), the Code connection and Exports tabs. Times are cumulative. Voice-over lines are written to be read at about 150 words a minute; each block's line fits its slot.

**Rules for the recording**

- The app must work in the video exactly as a judge will see it after installing from the distribution link. Record on the **production** environment install, not the development one (no "DEV" badge in the panel).
- Never show: Bitbucket's webhook settings or request log (the URL contains a secret token), the terminal with `forge variables`, API tokens, personal emails or real names. Use demo accounts such as "Priya (Product)", "Quinn (QA)", "Dev Dana". TODO(user): choose the demo account names.
- No third-party music without a licence (rules). Use none, or a licensed / royalty-free track you can name.
- Do not say "hash", "baseline" or "evidence". Say "sign-off", "the version QA approved", "the code QA tested".
- Do not show or describe anything listed as **not built** below.

## Before recording: what must be true

**Which data to record on.** Two ways to get the demo content:

- **Seeded PAY project** (`scripts/seed-demo.ts --apply`, T-1603): PAY keys from requirements.md §6, fix version 2.4, real Bitbucket commits and PRs #41 and #57. Needed for the release card, the release gate and "Is release 2.4 ready?". This script follows that path.
- **Demo tab** ("Use demo data", T-1602): one click in any project, no repository, no fix version, no custom statuses. Issue keys are whatever the project gives. Use it for segment 9b below and as the fallback if the seed run fails. The code change then comes from "Simulate a push" (commit marked `[simulated]`, repository `demo/payment-service`) instead of a real push.


| Needed for | Check | Task / status (Dec 17) |
| --- | --- | --- |
| Everything | Seed script run on the recording site (`scripts/seed-demo.ts --apply`), PAY keys match the table in requirements.md §6. If the keys differ, replace them in this script. | T-1603 built, never run on a site; fallback: Demo tab |
| PAY-118 score 76 | Project settings: high-risk path `src/payment/**`; `BITBUCKET_TOKEN` set so file lists come through; PAY-118 in QA Approved; fix version 2.4 unreleased | T-1103 built; ADR-0002 amendment 2 just built |
| PAY-102 score and echo | **94 needs an echo** (R11 +10): PAY-130 must still say ₹1,00,000 and the echo search must have run (it runs in the background after the edit; allow a minute). Echo search covers Jira issues only, so the "Payment limits spec" Confluence page is **not** found. Without the echo PAY-102 scores **84**, still Critical. Say "Critical", not the number, unless the echo shows. | T-0703 built (Jira only), live check pending |
| Code lane turns red | Webhook on `payment-service` delivering 202 (works since Dec 17, "webhook check 8") | T-0405 live |
| Release gate | Status "Ready for Release" exists in the PAY workflow (the live workflow had none on Dec 16); ChangeGuard release gate added to that transition; gate switched on in settings | T-1104 built, live pending |
| Rovo segment | Rovo on the recording site; agent "ChangeGuard" answers the starters | T-1403 built, live pending |
| MCP segment (optional) | `rovo:mcp` enabled in Atlassian Administration for the install; an MCP client connected | T-1404 built, enablement pending |
| Retest tasks | PAY-110…112 linked as tests of PAY-102 | T-1001 built, live pending |

| Demo tab segment | Recording user is a project admin; a second, empty project to run "Use demo data" in live | T-1602 built, live pending |

**Not built (Dec 18), so cut from the PRD script:** the Confluence echo (PRD step 4 has two echoes; only the Jira one, PAY-130, is built), Teamwork Graph owning team (step 8), the "Draft test updates" panel button (use Rovo chat instead), design docs, audit export in a file (the CSV shows as text to copy). Never say "Runs on Atlassian".

## Shot list

### 1. The problem — 0:00 to 0:22

**Shot:** Title card "ChangeGuard" over a Jira board with PAY-102 in QA Approved. Cut to the PAY-102 issue view with the status lozenge "QA Approved".

**Voice-over:**
> QA approved this story on Friday. On Monday, the limit in the story changed, and a "small refactor" landed in the code. Jira still says approved. Nobody retests, and the old behaviour ships. ChangeGuard fixes that.

### 2. No setup, and what a sign-off covers — 0:22 to 0:45

**Clicks:**
1. Open PAY-102. Scroll to the **ChangeGuard** panel.
2. Hover the timeline: story lane v1 → v2, code lane with PR #41, QA marker on v2.

**Voice-over:**
> ChangeGuard was installed with no setup. It found the acceptance criteria field and the QA Approved status by name. Each sign-off covers one version of the story and the code QA tested. Here QA approved version 2, at pull request 41.

*(If recording on a state where PAY-102 is already stale, start this shot on PAY-140 instead, which stays green, and say "Sign-offs current".)*

### 3. Requirement change — 0:45 to 1:25

**Clicks (logged in as the product owner):**
1. Edit the PAY-102 description: "₹1,00,000" → "₹50,000", and add "Premium customers are exempt." Save twice within a few seconds (shows that quick saves merge into one version).
2. The panel refreshes: the nudge "Your edit invalidated QA's sign-off on v2. Notify QA?"
3. Type in **Why did this change?**: `Compliance asked for a lower cap`. Click **Save reason**.
4. Click **Notify QA**, then **confirm** in the dialog.
5. Show the new Jira comment mentioning QA.

**Voice-over:**
> Now the product owner lowers the limit and adds an exemption. Two saves become one new version. ChangeGuard tells her right away that her edit made QA's sign-off stale. She records why, and notifies QA. That comment is written only after she confirms.

### 4. QA's view — 1:25 to 2:15

**Clicks (as QA):**
1. Sidebar: point to the ChangeGuard status "Stale" with its one-line cause (2 s).
2. Panel headline: "QA sign-off is stale. QA approved v2; the story changed since: v2 → v3." Risk band **Critical**.
3. **What changed** tab: before/after text, "1,00,000" struck, "50,000" added, "Premium customers are exempt" added.
4. **Impact** tab: tests PAY-110, PAY-111, PAY-112 first (they cover the changed criteria), sub-task PAY-103, dependent PAY-104, the two code files from PR #41.
5. **Risk** tab: each rule with points and its reason.

**Voice-over:**
> QA sees it in the sidebar, before opening anything. The panel says which sign-off is stale and why. What changed shows the edit word by word, with the number called out. Impact lists the tests to rerun, the linked work, and the two files from pull request 41 that implemented the old limit. The risk is Critical, and every point has a rule and a reason: QA's approval is stale, a number changed, an exemption was added, three tests are linked, and release 2.4 is not out yet.

*(If the echo shows live: point to it — "PAY-130 still says 1,00,000" — and say "94, Critical". Add 8 s and take them from section 9. Do not mention the Confluence page: Confluence search is not switched on.)*

### 5. Code change after QA — 2:15 to 2:50

**Clicks:**
1. Cut to a terminal or Bitbucket's web editor (not settings). On branch `PAY-118-rounding`, commit "Refactor limit rounding" changing `src/payment/Rounding.java` and `src/payment/LimitValidator.java`; push. Merge PR #57.
2. Open PAY-118 (QA Approved). Wait, or cut: "under a minute later". Reload.
3. Timeline: the code lane turns red after QA's marker.
4. **Code** tab: the commit, its two files, "material", high-risk path marked.
5. **Risk** tab: **76, High** — R1 25, R13 20, R14 10, R7 6, R8 10, R9 5.

**Voice-over:**
> The other half: code. On PAY-118, QA approved, then a developer pushed "Refactor limit rounding" to payment code and merged it. Within a minute, the code lane turns red. The panel names the commit and the two payment files. A material code change after QA, on a high-risk path: 76, High.

### 6. Contrast: what stays quiet — 2:50 to 3:05

**Clicks:**
1. Open PAY-140: typo fix in the description; headline stays green "Sign-offs current".
2. Its Code tab: a test-only commit `test/payment/LimitValidatorTest.java` marked "minor".

**Voice-over:**
> Not every change matters. A typo fix and a commit that only touches tests leave the sign-off green. That is how ChangeGuard avoids alert fatigue.

### 7. From finding to fix — 3:05 to 3:45

**Clicks:**
1. Back on PAY-102. Open Rovo chat, pick agent **ChangeGuard**, ask: `Draft updated test cases for PAY-102.` Show the Given/When/Then draft for the premium-customer exemption (agent writes, nothing is created).
2. Panel: **Create retest tasks** → confirmation lists PAY-110, PAY-111, PAY-112 → **Confirm**. Show the three new Tasks linked to PAY-102.
3. After "retesting": **Sign off as QA** → **Re-approve current state**. Headline turns green.
4. **History** tab: v3 with the reason "Compliance asked for a lower cap", the stale sign-off, the retest tasks, the re-approval.

**Voice-over:**
> QA asks the ChangeGuard agent in Rovo to draft a test for the new exemption. Then one click creates the retest tasks, after a confirmation. Clicking twice would not create duplicates. After retesting, QA re-approves the current version and code. The panel turns green, and the history keeps the reason, the tasks and who re-approved.

### 8. Release manager — 3:45 to 4:25

**Clicks:**
1. Project sidebar → **ChangeGuard** project page. Release **2.4** card: stale approvals by kind of change (story / code) and band. The stale table below; filter by "code".
2. On PAY-118 (still stale, High), try the transition to **Ready for Release**. Show the block message: "ChangeGuard: QA sign-off covers … Re-approve or dismiss first."
3. Rovo chat: `Is release 2.4 ready? What is still stale?` Show the answer with issue keys and commit ids.
4. *(Optional, 8 s, only if T-1404 passes)* MCP client: call `list-stale-approvals` for PAY and show the same list.

**Voice-over:**
> The release manager sees release 2.4 on one page: which approvals still hold, and which went stale because of the story or the code. If the team switches on the release gate, a story with a stale High or Critical sign-off cannot move to Ready for Release. And anyone can just ask Rovo: is release 2.4 ready? *(MCP: The same checks are tools for any MCP client.)*

### 9. Audit and close — 4:25 to 4:40

**Clicks:**
1. Project page: **Export** for 2.4 → the CSV text (one row per sign-off). Show it pasted in a spreadsheet for 2 s.
2. End card: "ChangeGuard — a sign-off covers the story and the code." Install link: TODO(user): install link or Marketplace URL.

### 9b. Optional replacement for segment 6: try it without a repository — 10 s

Use only if the video is under 4:50 without it; otherwise mention it in the Devpost judge instructions only.

**Clicks:** In an empty project: project page → **Demo** tab → **Use demo data** → confirm → "Demo data is ready." → **Simulate a push** → open the rounding story: the code lane is red.

**Voice-over:**
> No repository? The Demo tab builds the same example in any project, and Simulate a push shows code drift in one click.

**Voice-over:**
> For audits, export every sign-off in a release, with the version and code it covered. ChangeGuard: never let an outdated approval become a production defect.

## Timing summary

| # | Segment | Start | Length |
| --- | --- | --- | --- |
| 1 | Problem | 0:00 | 22 s |
| 2 | No setup, what a sign-off covers | 0:22 | 23 s |
| 3 | Requirement change | 0:45 | 40 s |
| 4 | QA's view | 1:25 | 50 s |
| 5 | Code change | 2:15 | 35 s |
| 6 | Contrast | 2:50 | 15 s |
| 7 | Finding to fix | 3:05 | 40 s |
| 8 | Release manager | 3:45 | 40 s |
| 9 | Audit and close | 4:25 | 15 s |
| | **Total** | | **4:40** |

20 s of slack under the 5:00 limit, for the echoes shot or a slower Rovo answer. If over: cut the MCP shot, then segment 9b, then shorten segment 6.

## Recording tips

- Record each segment separately and cut; pre-run Rovo questions once so the answer is quick, then record a fresh run (do not fake answers).
- The code push can be recorded live and trimmed: show the push, cut, show the panel with a "1 minute later" caption.
- Zoom the browser to 110–125% so panel text is readable at 1080p.
- Upload to YouTube as **Public**, title "ChangeGuard — Codegeist 2026", and put the link in Devpost.
