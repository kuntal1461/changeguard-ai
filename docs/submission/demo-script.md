# T-1704 Demo video script (target 4:45, hard limit under 5:00)

Rewritten Dec 20, 2026 for what is built and passed live. It uses the in-app demo data ("Use demo data" on the ChangeGuard project page), so it works on any site and the issue keys do not matter: stories are named by their summary. Times are cumulative. Voice-over is written for about 150 words a minute.

## Rules for the recording

- Record on the **production** install (no "(DEVELOPMENT)" label on the panel), on the Forge demo site `one-atlas-o8r4w.atlassian.net`, which has Rovo.
- Never show: Bitbucket webhook settings (the URL holds a secret token), a terminal with `forge variables`, API tokens, personal emails or real names.
- No third-party music without a licence. Use none, or a royalty-free track you can name.
- Do not say "hash", "baseline" or "evidence". Say "sign-off", "the version QA approved", "the code QA tested".
- Do not fake Rovo answers. Ask once to warm up, then record a fresh run.

## Before recording (about 15 minutes)

1. Production install on the demo site (Jira and Confluence), opened once as a project admin.
2. In an empty project (for example key `PAY`): project sidebar → **ChangeGuard** → **Demo** → **Use demo data** → confirm → wait for "Demo data is ready."
3. Set **Fix versions = 2.4** (unreleased) on "Implement payment transaction limit" and "Round limit checks to two decimals". Easiest: Releases → 2.4 → Add work items. Adding a fix version counts as a story change, so it makes sign-offs stale.
4. Open "Round limit checks to two decimals" → Sign off as **QA** → **Re-approve current state**, so it starts green ("Sign-offs current") and segment 4 shows a fresh, code-only stale sign-off. The limit story now reads "v2 → v4" instead of "v2 → v3": say "the story changed since QA approved", not a version number.
5. ChangeGuard settings: high-risk path `src/payment/**`. Optional for segment 7: add a "Ready for Release" status with the **ChangeGuard release gate** rule, and switch the gate on.
6. Optional for the echo shot: a Confluence page "Payment limits spec" saying "Maximum transaction amount is ₹1,00,000."
7. Zoom the browser to 110–125%. Close other tabs and notifications.

## Shot list

### 1. The problem: 0:00 to 0:20

**Shot:** Jira board, "Implement payment transaction limit" in QA Approved.

> QA approved this story. Then the limit in the story changed, and a small refactor landed in the code. Jira still says approved. Nobody retests, and the old behaviour ships. ChangeGuard fixes that.

### 2. One click, no setup: 0:20 to 0:40

**Clicks:** project sidebar → ChangeGuard → Demo tab → "Use demo data" (cut the wait) → "Demo data is ready."

> ChangeGuard needs no setup. It finds the acceptance criteria field and the sign-off statuses by name. To show it, the Demo tab builds a payments example in one click.

### 3. The story changed after QA: 0:40 to 1:45

**Clicks:** open "Implement payment transaction limit".

1. Sidebar glance: lozenge "Stale" and its one-line cause (2 s).
2. Panel timeline: story lane v1 → v2 → v3 → v4, QA marker on v2, the part after it red with "stale".
3. Headline "Dev and QA sign-offs are stale" with "QA approved v2; the story changed since: v2 → v4." (the last step is the fix version)
4. **What changed**: "1,00,000" struck, "50,000" added, "Premium customers are exempt" added.
5. **Impact**: the three linked tests first, then code files.
6. **Echoes**: "Show the transaction limit in the confirmation email still mentions 1,00,000" (and the Confluence page if prepared).
7. **Risk**: band and each rule with its points.

> QA sees it in the sidebar before opening anything. Each sign-off covers one version of the story. QA approved version 2; the product owner then cut the limit to fifty thousand and added an exemption. What changed shows the edit word by word. Impact lists the tests to rerun. Echoes finds the email story, and the spec page, that still promise the old limit. Every risk point has a rule and a reason.

### 4. Code changed after QA: 1:45 to 2:25

**Clicks:** Demo tab → **Simulate a push** → "Recorded … on …". Open "Round limit checks to two decimals", reload.

1. Timeline: the code lane turns red after QA's marker.
2. Headline "QA sign-off came before new code: 1 commit after sign-off (…), touching src/payment/Rounding.java and src/payment/LimitValidator.java."
3. **Code** tab: the commit, its files, "material"; **Risk**: "Touches high-risk path src/payment/ (+10)".

> The other half is code. QA approved this rounding story, then a developer pushed a refactor to payment code. With a real Bitbucket repository this arrives by webhook within seconds; here the Demo tab simulates it. The code lane turns red, and the panel names the commit and the files.

*(Optional 8 s: Bitbucket pull request with the ChangeGuard merge checks: "… has QA approval needing a retest before merge." Merge stays available.)*

### 5. What stays quiet: 2:25 to 2:40

**Clicks:** a story with a typo fix, or a docs-only commit marked "minor"; headline stays green "Sign-offs current".

> Not every change matters. A typo fix, or a commit that only touches tests or docs, leaves the sign-off green. That keeps the noise down.

### 6. From finding to fix: 2:40 to 3:40

**Clicks:** back on "Implement payment transaction limit".

1. **Draft test updates** → Rovo chat with the ChangeGuard agent → Given/When/Then drafts for the exemption (nothing is created).
2. **Create retest tasks (3)** → dialog → **Create tasks** → "Created …". Click again: "Retest tasks already exist…".
3. **Request re-approval** → **Add comment** → the comment mentioning the approvers with the reason "Compliance asked for a lower cap".
4. After "retesting": Sign off as QA → **Re-approve current state** → headline green.
5. **History**: the version with its reason, the stale sign-off, the tasks, the re-approval.

> QA asks the ChangeGuard agent in Rovo to draft tests for the exemption. One click creates the retest tasks, after a confirmation, and never twice. The re-approval request tells approvers what changed and why. After retesting, QA re-approves the current version, the panel turns green, and the history keeps every step.

### 7. Release manager: 3:40 to 4:30

**Clicks:**

1. Project page → **Releases**: the 2.4 card, stale approvals by role, kind of change and risk; the table, filtered by "code".
2. Optional: move a stale story to "Ready for Release": "ChangeGuard: QA sign-off covers v…, but … Re-approve or dismiss first."
3. Rovo chat: "Is release 2.4 ready? What is still stale?" The answer names the stories and links them.

> The release manager sees release 2.4 on one page: which approvals still hold, and which went stale because of the story or the code. With the release gate on, a story with a stale High or Critical sign-off cannot move to Ready for Release. And anyone can just ask Rovo.

### 8. Audit and close: 4:30 to 4:45

**Clicks:** **Exports** → Fix version 2.4 → **Build CSV**. End card: "ChangeGuard: a sign-off covers the story and the code." plus the install link.

> For audits, export every sign-off in a release with the version and code it covered. ChangeGuard: never let an outdated approval become a production defect.

## Timing

| # | Segment | Start | Length |
| --- | --- | --- | --- |
| 1 | Problem | 0:00 | 20 s |
| 2 | One click, no setup | 0:20 | 20 s |
| 3 | Story changed after QA | 0:40 | 65 s |
| 4 | Code changed after QA | 1:45 | 40 s |
| 5 | What stays quiet | 2:25 | 15 s |
| 6 | Finding to fix | 2:40 | 60 s |
| 7 | Release manager | 3:40 | 50 s |
| 8 | Audit and close | 4:30 | 15 s |
| | **Total** | | **4:45** |

If over 4:55: cut the optional Bitbucket shot, then the gate shot, then segment 5.

## Upload

YouTube, **Public**, title "ChangeGuard — Codegeist 2026". Put the link in the Devpost form (the user uploads; Claude never posts).
